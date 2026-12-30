import { Body, Controller, Get, HttpCode, Injectable, Module, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, OptionalAuth, StaffOnly, InArea } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { InventoryService } from '../inventory/inventory.service';

const PAID = `payment_status in ('paid', 'partially_refunded', 'refunded')`;

class RangeQuery {
  @ApiPropertyOptional({ default: 30 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(730) days = 30;
}

class EventDto {
  @ApiProperty() @IsString() @Matches(/^[A-Za-z0-9_-]{8,64}$/) sessionId: string;
  @ApiProperty() @IsIn(['page_view', 'product_view', 'add_to_cart', 'checkout_start']) type: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() productId?: string;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly inventory: InventoryService,
  ) {}

  private periodStats(storeId: string, days: number, offsetDays: number) {
    return this.db.one(
      `select coalesce(sum(total - refunded_total) filter (where ${PAID}), 0)::numeric(14,2) as revenue,
         count(*) filter (where ${PAID})::int as paid_orders,
         count(*)::int as orders,
         coalesce(avg(total) filter (where ${PAID}), 0)::numeric(12,2) as average_order_value,
         count(distinct coalesce(user_id::text, email))::int as customers
       from orders
       where store_id = $3 and placed_at >= now() - make_interval(days => $1::int + $2::int) and placed_at < now() - make_interval(days => $2::int) and status <> 'cancelled'`,
      [days, offsetDays, storeId],
    );
  }

  async summary(storeId: string, days: number) {
    const [current, previous, newCustomers, pending, inventory, statusBreakdown] = await Promise.all([
      this.periodStats(storeId, days, 0),
      this.periodStats(storeId, days, days),
      this.db.one(
        `select count(*)::int as count from store_customers c
         where c.store_id = $2 and c.created_at >= now() - make_interval(days => $1::int)
           and not exists (select 1 from store_members m where m.store_id = c.store_id and m.user_id = c.user_id)`,
        [days, storeId],
      ),
      this.db.one(
        `select count(*) filter (where status in ('confirmed', 'processing'))::int as to_fulfil, count(*) filter (where status = 'pending')::int as awaiting_payment,
           count(*) filter (where receipt_status = 'submitted' and payment_status <> 'paid' and status <> 'cancelled')::int as receipts_to_check
         from orders where store_id = $1`,
        [storeId],
      ),
      this.inventory.stats(storeId),
      this.db.many(
        `select status, count(*)::int as count from orders where store_id = $2 and placed_at >= now() - make_interval(days => $1::int) group by status order by count desc`,
        [days, storeId],
      ),
    ]);
    const change = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null);
    return {
      days,
      current: { ...current, newCustomers: newCustomers.count },
      previous,
      change: {
        revenue: change(current.revenue, previous.revenue),
        orders: change(current.orders, previous.orders),
        averageOrderValue: change(current.average_order_value, previous.average_order_value),
      },
      pending,
      inventory,
      statusBreakdown,
    };
  }

  async breakdown(storeId: string, days: number) {
    const [methods, cities] = await Promise.all([
      this.db.many(
        `select coalesce(payment_method, case when payment_provider = 'manual' then 'cod' else payment_provider end) as method,
           count(*)::int as orders, coalesce(sum(total - refunded_total), 0)::numeric(14,2) as revenue
         from orders where store_id = $2 and ${PAID} and placed_at >= now() - make_interval(days => $1::int)
         group by 1 order by revenue desc`,
        [days, storeId],
      ),
      this.db.many(
        `select initcap(lower(trim(shipping_address->>'city'))) as city, count(*)::int as orders, coalesce(sum(total - refunded_total), 0)::numeric(14,2) as revenue
         from orders where store_id = $2 and ${PAID} and placed_at >= now() - make_interval(days => $1::int) and coalesce(trim(shipping_address->>'city'), '') <> ''
         group by 1 order by revenue desc limit 8`,
        [days, storeId],
      ),
    ]);
    return { methods, cities };
  }

  trend(storeId: string, days: number) {
    return this.db.many(
      `select d::date as date,
         coalesce(sum(o.total - o.refunded_total) filter (where o.${PAID}), 0)::numeric(14,2) as revenue,
         count(o.id)::int as orders
       from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d
       left join orders o on o.placed_at::date = d::date and o.status <> 'cancelled' and o.store_id = $2
       group by d order by d`,
      [days, storeId],
    );
  }

  bestSellers(storeId: string, days: number) {
    return this.db.many(
      `select i.product_id, max(i.title) as title, sum(i.quantity)::int as units, sum(i.total)::numeric(14,2) as revenue,
         (select slug from products where id = i.product_id) as slug,
         (select url from product_images where product_id = i.product_id order by sort_order limit 1) as image
       from order_items i join orders o on o.id = i.order_id
       where o.store_id = $2 and o.${PAID} and o.placed_at >= now() - make_interval(days => $1::int)
       group by i.product_id order by units desc limit 10`,
      [days, storeId],
    );
  }

  productPerformance(storeId: string, days: number) {
    return this.db.many(
      `select p.id, p.title, p.slug,
         coalesce(v.views, 0) as views, coalesce(c.adds, 0) as add_to_carts, coalesce(s.units, 0) as units, coalesce(s.revenue, 0) as revenue,
         case when coalesce(v.views, 0) > 0 then round(coalesce(s.orders, 0)::numeric / v.views * 100, 2) else null end as conversion_rate
       from products p
       left join (select product_id, count(*)::int as views from analytics_events where store_id = $2 and type = 'product_view' and created_at >= now() - make_interval(days => $1::int) group by product_id) v on v.product_id = p.id
       left join (select product_id, count(*)::int as adds from analytics_events where store_id = $2 and type = 'add_to_cart' and created_at >= now() - make_interval(days => $1::int) group by product_id) c on c.product_id = p.id
       left join (
         select i.product_id, sum(i.quantity)::int as units, sum(i.total)::numeric(14,2) as revenue, count(distinct o.id)::int as orders
         from order_items i join orders o on o.id = i.order_id
         where o.store_id = $2 and o.${PAID} and o.placed_at >= now() - make_interval(days => $1::int) group by i.product_id
       ) s on s.product_id = p.id
       where p.status = 'active' and p.store_id = $2
       order by revenue desc nulls last, views desc nulls last limit 50`,
      [days, storeId],
    );
  }

  async conversion(storeId: string, days: number) {
    const funnel = await this.db.one(
      `select count(distinct session_id) filter (where type = 'page_view')::int as sessions,
         count(distinct session_id) filter (where type = 'product_view')::int as product_views,
         count(distinct session_id) filter (where type = 'add_to_cart')::int as add_to_cart,
         count(distinct session_id) filter (where type = 'checkout_start')::int as checkout_start
       from analytics_events where store_id = $2 and created_at >= now() - make_interval(days => $1::int)`,
      [days, storeId],
    );
    const { purchases } = await this.db.one(
      `select count(*)::int as purchases from orders where store_id = $2 and ${PAID} and placed_at >= now() - make_interval(days => $1::int)`,
      [days, storeId],
    );
    const rate = funnel.sessions ? Math.round((purchases / funnel.sessions) * 10000) / 100 : null;
    return { ...funnel, purchases, conversionRate: rate, note: 'Sessions are counted from first-party page view events and exclude visitors who block scripts.' };
  }

  lowStock(storeId: string) {
    return this.db.many(
      `select v.id, v.sku, v.title as variant_title, v.stock, v.low_stock_threshold, p.id as product_id, p.title
       from product_variants v join products p on p.id = v.product_id
       where p.store_id = $1 and v.is_active and p.status = 'active' and v.stock <= v.low_stock_threshold
       order by v.stock asc limit 25`,
      [storeId],
    );
  }

  async track(storeId: string, dto: EventDto, user?: AuthUser) {
    if (dto.productId) {
      const owned = await this.db.maybeOne(`select 1 from products where id = $1 and store_id = $2`, [dto.productId, storeId]);
      if (!owned) return;
    }
    await this.db.exec(`insert into analytics_events (store_id, session_id, user_id, type, product_id) values ($1, $2, $3, $4, $5)`, [
      storeId, dto.sessionId, user?.id ?? null, dto.type, dto.productId ?? null,
    ]);
  }
}

@ApiTags('admin:reports')
@ApiBearerAuth()
@StaffOnly()
@InArea('reports')
@Controller('admin/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary') summary(@CurrentStore() store: StoreContext, @Query() q: RangeQuery) { return this.reports.summary(store.id, q.days); }
  @Get('breakdown') breakdown(@CurrentStore() store: StoreContext, @Query() q: RangeQuery) { return this.reports.breakdown(store.id, q.days); }
  @Get('trend') trend(@CurrentStore() store: StoreContext, @Query() q: RangeQuery) { return this.reports.trend(store.id, q.days); }
  @Get('best-sellers') bestSellers(@CurrentStore() store: StoreContext, @Query() q: RangeQuery) { return this.reports.bestSellers(store.id, q.days); }
  @Get('products') products(@CurrentStore() store: StoreContext, @Query() q: RangeQuery) { return this.reports.productPerformance(store.id, q.days); }
  @Get('conversion') conversion(@CurrentStore() store: StoreContext, @Query() q: RangeQuery) { return this.reports.conversion(store.id, q.days); }
  @Get('low-stock') lowStock(@CurrentStore() store: StoreContext) { return this.reports.lowStock(store.id); }
}

@ApiTags('analytics')
@OptionalAuth()
@Controller('events')
export class EventsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @HttpCode(204)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async track(@CurrentStore() store: StoreContext, @Body() dto: EventDto, @CurrentUser() user?: AuthUser) {
    await this.reports.track(store.id, dto, user);
  }
}

@Module({ controllers: [ReportsController, EventsController], providers: [ReportsService] })
export class ReportsModule {}
