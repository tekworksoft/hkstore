import { Body, Controller, Get, HttpCode, Injectable, Module, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, OptionalAuth, StaffOnly } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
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

  private periodStats(days: number, offsetDays: number) {
    return this.db.one(
      `select coalesce(sum(total - refunded_total) filter (where ${PAID}), 0)::numeric(14,2) as revenue,
         count(*) filter (where ${PAID})::int as paid_orders,
         count(*)::int as orders,
         coalesce(avg(total) filter (where ${PAID}), 0)::numeric(12,2) as average_order_value,
         count(distinct coalesce(user_id::text, email))::int as customers
       from orders
       where placed_at >= now() - make_interval(days => $1::int + $2::int) and placed_at < now() - make_interval(days => $2::int) and status <> 'cancelled'`,
      [days, offsetDays],
    );
  }

  async summary(days: number) {
    const [current, previous, newCustomers, pending, inventory, statusBreakdown] = await Promise.all([
      this.periodStats(days, 0),
      this.periodStats(days, days),
      this.db.one(`select count(*)::int as count from profiles where role = 'customer' and created_at >= now() - make_interval(days => $1::int)`, [days]),
      this.db.one(`select count(*) filter (where status in ('confirmed', 'processing'))::int as to_fulfil, count(*) filter (where status = 'pending')::int as awaiting_payment from orders`),
      this.inventory.stats(),
      this.db.many(`select status, count(*)::int as count from orders where placed_at >= now() - make_interval(days => $1::int) group by status order by count desc`, [days]),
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

  trend(days: number) {
    return this.db.many(
      `select d::date as date,
         coalesce(sum(o.total - o.refunded_total) filter (where o.${PAID}), 0)::numeric(14,2) as revenue,
         count(o.id)::int as orders
       from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d
       left join orders o on o.placed_at::date = d::date and o.status <> 'cancelled'
       group by d order by d`,
      [days],
    );
  }

  bestSellers(days: number) {
    return this.db.many(
      `select i.product_id, max(i.title) as title, sum(i.quantity)::int as units, sum(i.total)::numeric(14,2) as revenue,
         (select slug from products where id = i.product_id) as slug,
         (select url from product_images where product_id = i.product_id order by sort_order limit 1) as image
       from order_items i join orders o on o.id = i.order_id
       where o.${PAID} and o.placed_at >= now() - make_interval(days => $1::int)
       group by i.product_id order by units desc limit 10`,
      [days],
    );
  }

  productPerformance(days: number) {
    return this.db.many(
      `select p.id, p.title, p.slug,
         coalesce(v.views, 0) as views, coalesce(c.adds, 0) as add_to_carts, coalesce(s.units, 0) as units, coalesce(s.revenue, 0) as revenue,
         case when coalesce(v.views, 0) > 0 then round(coalesce(s.orders, 0)::numeric / v.views * 100, 2) else null end as conversion_rate
       from products p
       left join (select product_id, count(*)::int as views from analytics_events where type = 'product_view' and created_at >= now() - make_interval(days => $1::int) group by product_id) v on v.product_id = p.id
       left join (select product_id, count(*)::int as adds from analytics_events where type = 'add_to_cart' and created_at >= now() - make_interval(days => $1::int) group by product_id) c on c.product_id = p.id
       left join (
         select i.product_id, sum(i.quantity)::int as units, sum(i.total)::numeric(14,2) as revenue, count(distinct o.id)::int as orders
         from order_items i join orders o on o.id = i.order_id where o.${PAID} and o.placed_at >= now() - make_interval(days => $1::int) group by i.product_id
       ) s on s.product_id = p.id
       where p.status = 'active'
       order by revenue desc nulls last, views desc nulls last limit 50`,
      [days],
    );
  }

  async conversion(days: number) {
    const funnel = await this.db.one(
      `select count(distinct session_id) filter (where type = 'page_view')::int as sessions,
         count(distinct session_id) filter (where type = 'product_view')::int as product_views,
         count(distinct session_id) filter (where type = 'add_to_cart')::int as add_to_cart,
         count(distinct session_id) filter (where type = 'checkout_start')::int as checkout_start
       from analytics_events where created_at >= now() - make_interval(days => $1::int)`,
      [days],
    );
    const { purchases } = await this.db.one(
      `select count(*)::int as purchases from orders where ${PAID} and placed_at >= now() - make_interval(days => $1::int)`,
      [days],
    );
    const rate = funnel.sessions ? Math.round((purchases / funnel.sessions) * 10000) / 100 : null;
    return { ...funnel, purchases, conversionRate: rate, note: 'Sessions are counted from first-party page view events and exclude visitors who block scripts.' };
  }

  lowStock() {
    return this.db.many(
      `select v.id, v.sku, v.title as variant_title, v.stock, v.low_stock_threshold, p.id as product_id, p.title
       from product_variants v join products p on p.id = v.product_id
       where v.is_active and p.status = 'active' and v.stock <= v.low_stock_threshold
       order by v.stock asc limit 25`,
    );
  }

  async track(dto: EventDto, user?: AuthUser) {
    await this.db.exec(`insert into analytics_events (session_id, user_id, type, product_id) values ($1, $2, $3, $4)`, [
      dto.sessionId, user?.id ?? null, dto.type, dto.productId ?? null,
    ]);
  }
}

@ApiTags('admin:reports')
@ApiBearerAuth()
@StaffOnly()
@Controller('admin/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary') summary(@Query() q: RangeQuery) { return this.reports.summary(q.days); }
  @Get('trend') trend(@Query() q: RangeQuery) { return this.reports.trend(q.days); }
  @Get('best-sellers') bestSellers(@Query() q: RangeQuery) { return this.reports.bestSellers(q.days); }
  @Get('products') products(@Query() q: RangeQuery) { return this.reports.productPerformance(q.days); }
  @Get('conversion') conversion(@Query() q: RangeQuery) { return this.reports.conversion(q.days); }
  @Get('low-stock') lowStock() { return this.reports.lowStock(); }
}

@ApiTags('analytics')
@OptionalAuth()
@Controller('events')
export class EventsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @HttpCode(204)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async track(@Body() dto: EventDto, @CurrentUser() user?: AuthUser) {
    await this.reports.track(dto, user);
  }
}

@Module({ controllers: [ReportsController, EventsController], providers: [ReportsService] })
export class ReportsModule {}
