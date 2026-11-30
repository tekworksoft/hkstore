import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/auth.decorators';
import { AuthGuard } from '../../common/auth/auth.guard';
import { DatabaseService } from '../../common/database/database.service';
import { insertSql, pickColumns, QueryBuilder, updateSql } from '../../common/database/sql';
import { orderBy, pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';
import { PRODUCT_CARD_JOINS, PRODUCT_CARD_SELECT } from '../catalog/catalog.service';
import { EmailService } from '../email/email.service';

const ADDRESS_COLUMNS = ['label', 'full_name', 'line1', 'line2', 'city', 'region', 'postal_code', 'country', 'phone', 'is_default'];

export interface CustomerFilters extends PageQueryDto {
  status?: string;
  groupId?: string;
  role?: string;
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly email: EmailService,
    private readonly audit: AuditService,
    private readonly guard: AuthGuard,
  ) {}

  async me(user: AuthUser) {
    const profile = await this.db.one(
      `select p.id, p.email, p.full_name, p.phone, p.role, p.status, p.marketing_opt_in, p.created_at, p.welcomed_at,
         g.name as group_name, g.discount_percent as group_discount
       from profiles p left join customer_groups g on g.id = p.group_id where p.id = $1`,
      [user.id],
      'Profile',
    );
    if (!profile.welcomed_at) {
      const claimed = await this.db.exec(`update profiles set welcomed_at = now() where id = $1 and welcomed_at is null`, [user.id]);
      if (claimed) await this.email.enqueue('welcome', { email: profile.email, name: profile.full_name }, { name: profile.full_name?.split(' ')[0] || 'there' });
    }
    const { welcomed_at, ...rest } = profile;
    return rest;
  }

  async updateProfile(user: AuthUser, dto: { fullName?: string; phone?: string; marketingOptIn?: boolean }) {
    await this.db.one(...updateSql('profiles', user.id, pickColumns(dto, ['full_name', 'phone', 'marketing_opt_in']), 'id', 'id'));
    this.guard.invalidate(user.id);
    return this.me(user);
  }

  addresses(userId: string) {
    return this.db.many(`select * from addresses where user_id = $1 order by is_default desc, created_at desc`, [userId]);
  }

  async saveAddress(userId: string, id: string | null, dto: object) {
    return this.db.transaction(async (tx) => {
      const data = pickColumns(dto, ADDRESS_COLUMNS);
      if (data.is_default) await tx.exec(`update addresses set is_default = false where user_id = $1 and is_default`, [userId]);
      if (id) {
        await tx.one(`select id from addresses where id = $1 and user_id = $2`, [id, userId], 'Address');
        return tx.one(...updateSql('addresses', id, data));
      }
      const { count } = await tx.one<{ count: number }>(`select count(*)::int as count from addresses where user_id = $1`, [userId]);
      if (count >= 20) throw new ForbiddenException('You can save up to 20 addresses.');
      return tx.one(...insertSql('addresses', { ...data, user_id: userId, is_default: data.is_default ?? count === 0 }));
    });
  }

  async deleteAddress(userId: string, id: string) {
    await this.db.one(`delete from addresses where id = $1 and user_id = $2 returning id`, [id, userId], 'Address');
  }

  wishlist(userId: string) {
    return this.db.many(
      `select ${PRODUCT_CARD_SELECT}, w.created_at as saved_at
       from wishlist_items w join products p on p.id = w.product_id ${PRODUCT_CARD_JOINS}
       where w.user_id = $1 and p.status = 'active' order by w.created_at desc`,
      [userId],
    );
  }

  async toggleWishlist(userId: string, productId: string, add: boolean) {
    if (add) {
      await this.db.one(`select id from products where id = $1 and status = 'active'`, [productId], 'Product');
      await this.db.exec(`insert into wishlist_items (user_id, product_id) values ($1, $2) on conflict do nothing`, [userId, productId]);
    } else {
      await this.db.exec(`delete from wishlist_items where user_id = $1 and product_id = $2`, [userId, productId]);
    }
    const ids = await this.db.many(`select product_id from wishlist_items where user_id = $1`, [userId]);
    return { productIds: ids.map((r) => r.product_id) };
  }

  async adminList(filters: CustomerFilters) {
    const qb = new QueryBuilder();
    qb.whereIf(filters.status, `p.status = ?::account_status`);
    qb.whereIf(filters.groupId, `p.group_id = ?`);
    qb.whereIf(filters.role, `p.role = ?::user_role`);
    if (filters.q) qb.where(`(p.email ilike ? or p.full_name ilike ? or p.phone ilike ?)`, `%${filters.q}%`, `%${filters.q}%`, `%${filters.q}%`);
    const { limit, offset } = pageWindow(filters);
    const rows = await this.db.many(
      `select p.id, p.email, p.full_name, p.phone, p.role, p.status, p.created_at, g.name as group_name,
         coalesce(s.order_count, 0) as order_count, coalesce(s.total_spent, 0) as total_spent, s.last_order_at,
         count(*) over() as total_count
       from profiles p
       left join customer_groups g on g.id = p.group_id
       left join lateral (
         select count(*)::int as order_count, sum(total - refunded_total) filter (where payment_status in ('paid', 'partially_refunded')) as total_spent, max(placed_at) as last_order_at
         from orders where user_id = p.id
       ) s on true
       ${qb.whereSql}
       order by ${orderBy(filters.sort, filters.direction, { created: 'p.created_at', email: 'p.email', spent: 'total_spent', orders: 'order_count' }, 'p.created_at desc')}
       limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows, filters);
  }

  async adminDetail(id: string) {
    const profile = await this.db.one(
      `select p.*, g.name as group_name from profiles p left join customer_groups g on g.id = p.group_id where p.id = $1`,
      [id],
      'Customer',
    );
    const [addresses, stats, orders, tickets] = await Promise.all([
      this.addresses(id),
      this.db.one(
        `select count(*)::int as order_count,
           coalesce(sum(total - refunded_total) filter (where payment_status in ('paid', 'partially_refunded')), 0) as total_spent,
           coalesce(avg(total) filter (where payment_status in ('paid', 'partially_refunded')), 0)::numeric(12,2) as average_order
         from orders where user_id = $1`,
        [id],
      ),
      this.db.many(`select id, number, status, payment_status, total, currency, placed_at from orders where user_id = $1 order by placed_at desc limit 50`, [id]),
      this.db.many(`select id, subject, status, created_at from support_tickets where user_id = $1 order by created_at desc limit 20`, [id]),
    ]);
    return { ...profile, addresses, stats, orders, tickets };
  }

  async adminUpdate(id: string, dto: { status?: string; groupId?: string | null; role?: string; fullName?: string }, actor: AuthUser, ip: string | null) {
    if (dto.role !== undefined && actor.role !== 'admin') throw new ForbiddenException('Only administrators can change roles.');
    if (id === actor.id && (dto.role !== undefined || dto.status === 'suspended')) throw new ForbiddenException('You cannot change your own role or suspend yourself.');
    const data = pickColumns(dto, ['status', 'group_id', 'role', 'full_name']);
    await this.db.one(...updateSql('profiles', id, data, 'id', 'id'));
    this.guard.invalidate(id);
    await this.audit.log({ actorId: actor.id, action: 'update', entity: 'Customer', entityId: id, data, ip });
    return this.adminDetail(id);
  }
}
