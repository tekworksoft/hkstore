import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/auth.decorators';
import { AuthGuard } from '../../common/auth/auth.guard';
import { DatabaseService } from '../../common/database/database.service';
import { insertSql, pickColumns, QueryBuilder, updateSql } from '../../common/database/sql';
import { orderBy, pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';
import { StoreContext } from '../../common/store/store-context';
import { PRODUCT_CARD_JOINS, PRODUCT_CARD_SELECT } from '../catalog/catalog.service';
import { EmailService } from '../email/email.service';

const ADDRESS_COLUMNS = ['label', 'full_name', 'line1', 'line2', 'city', 'region', 'postal_code', 'country', 'phone', 'is_default'];

export interface CustomerFilters extends PageQueryDto {
  status?: string;
  groupId?: string;
  role?: string;
}

const ROLE_SQL = `case when s.owner_id = p.id or m.role = 'owner' then 'admin' when m.role = 'staff' then 'staff' else 'customer' end`;

@Injectable()
export class CustomersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly email: EmailService,
    private readonly audit: AuditService,
    private readonly guard: AuthGuard,
  ) {}

  async me(user: AuthUser, store?: StoreContext) {
    const profile = await this.db.one(
      `select p.id, p.email, p.full_name, p.phone, p.status, p.marketing_opt_in, p.created_at, p.welcomed_at, p.platform_role,
         g.name as group_name, g.discount_percent as group_discount
       from profiles p
       left join store_customers c on c.user_id = p.id and c.store_id = $2
       left join customer_groups g on g.id = c.group_id
       where p.id = $1`,
      [user.id, store?.id ?? null],
      'Profile',
    );
    if (!profile.welcomed_at && store) {
      const claimed = await this.db.exec(`update profiles set welcomed_at = now() where id = $1 and welcomed_at is null`, [user.id]);
      if (claimed) await this.email.enqueue('welcome', { email: profile.email, name: profile.full_name }, { name: profile.full_name?.split(' ')[0] || 'there' }, this.db, store.id);
    }
    const stores = await this.db.many(
      `select s.id, s.slug, s.name, s.status, m.role from store_members m join stores s on s.id = m.store_id where m.user_id = $1 order by s.created_at`,
      [user.id],
    );
    const { welcomed_at, ...rest } = profile;
    return { ...rest, role: user.role, stores };
  }

  async updateProfile(user: AuthUser, dto: { fullName?: string; phone?: string; marketingOptIn?: boolean }, store?: StoreContext) {
    await this.db.one(...updateSql('profiles', user.id, pickColumns(dto, ['full_name', 'phone', 'marketing_opt_in']), 'id', 'id'));
    this.guard.invalidate(user.id);
    return this.me(user, store);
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

  wishlist(storeId: string, userId: string) {
    return this.db.many(
      `select ${PRODUCT_CARD_SELECT}, w.created_at as saved_at
       from wishlist_items w join products p on p.id = w.product_id ${PRODUCT_CARD_JOINS}
       where w.user_id = $1 and w.store_id = $2 and p.status = 'active' order by w.created_at desc`,
      [userId, storeId],
    );
  }

  async toggleWishlist(storeId: string, userId: string, productId: string, add: boolean) {
    if (add) {
      await this.db.one(`select id from products where id = $1 and status = 'active' and store_id = $2`, [productId, storeId], 'Product');
      await this.db.exec(`insert into wishlist_items (store_id, user_id, product_id) values ($1, $2, $3) on conflict do nothing`, [storeId, userId, productId]);
    } else {
      await this.db.exec(`delete from wishlist_items where user_id = $1 and product_id = $2 and store_id = $3`, [userId, productId, storeId]);
    }
    const ids = await this.db.many(`select product_id from wishlist_items where user_id = $1 and store_id = $2`, [userId, storeId]);
    return { productIds: ids.map((r) => r.product_id) };
  }

  async adminList(store: StoreContext, filters: CustomerFilters) {
    const qb = new QueryBuilder().where(`c.store_id = ?`, store.id);
    qb.whereIf(filters.status, `c.status = ?::account_status`);
    qb.whereIf(filters.groupId, `c.group_id = ?`);
    qb.whereIf(filters.role, `${ROLE_SQL} = ?`);
    if (filters.q) qb.where(`(p.email ilike ? or p.full_name ilike ? or p.phone ilike ?)`, `%${filters.q}%`, `%${filters.q}%`, `%${filters.q}%`);
    const { limit, offset } = pageWindow(filters);
    const rows = await this.db.many(
      `select p.id, p.email, p.full_name, p.phone, ${ROLE_SQL} as role, c.status, c.created_at, g.name as group_name,
         coalesce(o.order_count, 0) as order_count, coalesce(o.total_spent, 0) as total_spent, o.last_order_at,
         count(*) over() as total_count
       from store_customers c
       join profiles p on p.id = c.user_id
       join stores s on s.id = c.store_id
       left join store_members m on m.store_id = c.store_id and m.user_id = c.user_id
       left join customer_groups g on g.id = c.group_id
       left join lateral (
         select count(*)::int as order_count, sum(total - refunded_total) filter (where payment_status in ('paid', 'partially_refunded')) as total_spent, max(placed_at) as last_order_at
         from orders where user_id = p.id and store_id = c.store_id
       ) o on true
       ${qb.whereSql}
       order by ${orderBy(filters.sort, filters.direction, { created: 'c.created_at', email: 'p.email', spent: 'total_spent', orders: 'order_count' }, 'c.created_at desc')}
       limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows, filters);
  }

  async adminDetail(store: StoreContext, id: string) {
    const profile = await this.db.one(
      `select p.id, p.email, p.full_name, p.phone, p.marketing_opt_in, c.status, c.group_id, c.created_at, g.name as group_name, ${ROLE_SQL} as role
       from store_customers c join profiles p on p.id = c.user_id join stores s on s.id = c.store_id
       left join store_members m on m.store_id = c.store_id and m.user_id = c.user_id
       left join customer_groups g on g.id = c.group_id
       where c.store_id = $1 and c.user_id = $2`,
      [store.id, id],
      'Customer',
    );
    const [addresses, stats, orders, tickets] = await Promise.all([
      this.addresses(id),
      this.db.one(
        `select count(*)::int as order_count,
           coalesce(sum(total - refunded_total) filter (where payment_status in ('paid', 'partially_refunded')), 0) as total_spent,
           coalesce(avg(total) filter (where payment_status in ('paid', 'partially_refunded')), 0)::numeric(12,2) as average_order
         from orders where user_id = $1 and store_id = $2`,
        [id, store.id],
      ),
      this.db.many(`select id, number, status, payment_status, total, currency, placed_at from orders where user_id = $1 and store_id = $2 order by placed_at desc limit 50`, [id, store.id]),
      this.db.many(`select id, subject, status, created_at from support_tickets where user_id = $1 and store_id = $2 order by created_at desc limit 20`, [id, store.id]),
    ]);
    return { ...profile, addresses, stats, orders, tickets };
  }

  async adminUpdate(store: StoreContext, id: string, dto: { status?: string; groupId?: string | null; role?: string; fullName?: string }, actor: AuthUser, ip: string | null) {
    await this.db.one(`select user_id from store_customers where store_id = $1 and user_id = $2`, [store.id, id], 'Customer');
    if (dto.role !== undefined && actor.role !== 'admin') throw new ForbiddenException('Only the store owner can change roles.');
    if (id === actor.id && (dto.role !== undefined || dto.status === 'suspended')) throw new ForbiddenException('You cannot change your own role or suspend yourself.');
    if (id === store.ownerId && dto.role !== undefined) throw new ForbiddenException('The store owner role cannot be changed.');
    if (dto.groupId) await this.db.one(`select id from customer_groups where id = $1 and store_id = $2`, [dto.groupId, store.id], 'Customer group');
    await this.db.transaction(async (tx) => {
      if (dto.status !== undefined || dto.groupId !== undefined) {
        await tx.exec(
          `update store_customers set status = coalesce($3::account_status, status), group_id = case when $4 then $5::uuid else group_id end
           where store_id = $1 and user_id = $2`,
          [store.id, id, dto.status ?? null, dto.groupId !== undefined, dto.groupId ?? null],
        );
      }
      if (dto.fullName) await tx.exec(`update profiles set full_name = $2 where id = $1`, [id, dto.fullName]);
      if (dto.role !== undefined) {
        if (!['customer', 'staff', 'admin'].includes(dto.role)) throw new BadRequestException('Unknown role');
        if (dto.role === 'customer') await tx.exec(`delete from store_members where store_id = $1 and user_id = $2`, [store.id, id]);
        else {
          await tx.exec(
            `insert into store_members (store_id, user_id, role) values ($1, $2, $3) on conflict (store_id, user_id) do update set role = excluded.role`,
            [store.id, id, dto.role === 'admin' ? 'owner' : 'staff'],
          );
        }
      }
    });
    this.guard.invalidate(id);
    await this.audit.log({ storeId: store.id, actorId: actor.id, action: 'update', entity: 'Customer', entityId: id, data: dto, ip });
    return this.adminDetail(store, id);
  }
}
