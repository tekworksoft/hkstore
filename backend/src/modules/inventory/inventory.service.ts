import { BadRequestException, Injectable } from '@nestjs/common';
import { DatabaseService, Tx } from '../../common/database/database.service';
import { QueryBuilder } from '../../common/database/sql';
import { orderBy, pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface StockChange {
  variantId: string;
  delta: number;
  reason: string;
  reference?: string | null;
  actorId?: string | null;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly db: DatabaseService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
  ) {}

  async adjust(change: StockChange, tx: Tx) {
    const row = await tx.maybeOne(
      `update product_variants v set stock = v.stock + $2
       from products p where v.id = $1 and p.id = v.product_id and v.stock + $2 >= 0
       returning v.id, v.sku::text as sku, v.stock, v.low_stock_threshold, p.title, v.title as variant_title, p.store_id`,
      [change.variantId, change.delta],
    );
    if (!row) throw new BadRequestException('Insufficient stock for this adjustment.');
    await tx.exec(
      `insert into inventory_movements (variant_id, delta, stock_after, reason, reference, actor_id) values ($1, $2, $3, $4, $5, $6)`,
      [change.variantId, change.delta, row.stock, change.reason, change.reference ?? null, change.actorId ?? null],
    );
    const before = row.stock - change.delta;
    if (change.delta < 0 && row.stock <= row.low_stock_threshold && before > row.low_stock_threshold) {
      const title = `${row.title}${row.variant_title !== 'Default' ? ` — ${row.variant_title}` : ''}`;
      await this.email.notifyStoreAdmins(row.store_id, 'low_stock', { sku: row.sku, title, stock: row.stock }, tx);
      await this.notifications.notify({ storeId: row.store_id, audience: 'admin', type: 'low_stock', title: `Low stock: ${title}`, body: `${row.stock} units left (${row.sku})`, link: 'inventory?lowStock=true' }, tx);
    }
    return row;
  }

  adjustOne(storeId: string, change: StockChange) {
    return this.db.transaction(async (tx) => {
      await tx.one(`select id from product_variants where id = $1 and store_id = $2`, [change.variantId, storeId], 'Variant');
      return this.adjust(change, tx);
    });
  }

  async set(storeId: string, variantId: string, stock: number, reason: string, actorId: string | null) {
    return this.db.transaction(async (tx) => {
      const current = await tx.one<{ stock: number }>(`select stock from product_variants where id = $1 and store_id = $2 for update`, [variantId, storeId], 'Variant');
      if (current.stock === stock) return current;
      return this.adjust({ variantId, delta: stock - current.stock, reason, actorId }, tx);
    });
  }

  async list(storeId: string, query: PageQueryDto & { lowStock?: boolean }) {
    const qb = new QueryBuilder().where(`p.store_id = ?`, storeId).where(`p.status <> 'archived'`);
    if (query.q) qb.where(`(p.title ilike ? or v.sku::text ilike ?)`, `%${query.q}%`, `%${query.q}%`);
    if (query.lowStock) qb.where(`v.stock <= v.low_stock_threshold`);
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select v.id, v.sku, v.title as variant_title, v.stock, v.low_stock_threshold, v.is_active,
         p.id as product_id, p.title, p.slug, coalesce(v.price, p.price) as price,
         (select url from product_images where product_id = p.id order by sort_order limit 1) as image,
         count(*) over() as total_count
       from product_variants v join products p on p.id = v.product_id
       ${qb.whereSql}
       order by ${orderBy(query.sort, query.direction, { stock: 'v.stock', sku: 'v.sku', title: 'p.title' }, 'v.stock asc, p.title asc')}
       limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows, query);
  }

  async movements(storeId: string, variantId: string, query: PageQueryDto) {
    await this.db.one(`select id from product_variants where id = $1 and store_id = $2`, [variantId, storeId], 'Variant');
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select m.*, pr.email as actor_email, count(*) over() as total_count from inventory_movements m
       left join profiles pr on pr.id = m.actor_id
       where m.variant_id = $1 order by m.created_at desc limit $2 offset $3`,
      [variantId, limit, offset],
    );
    return toPage(rows, query);
  }

  async stats(storeId: string) {
    return this.db.one(
      `select count(*)::int as sku_count,
         coalesce(sum(v.stock), 0)::int as units,
         coalesce(sum(v.stock * coalesce(v.price, p.price)), 0)::numeric(14,2) as stock_value,
         count(*) filter (where v.stock = 0)::int as out_of_stock,
         count(*) filter (where v.stock > 0 and v.stock <= v.low_stock_threshold)::int as low_stock
       from product_variants v join products p on p.id = v.product_id
       where v.is_active and p.status = 'active' and p.store_id = $1`,
      [storeId],
    );
  }
}
