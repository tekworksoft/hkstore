import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Logger, Module, OnModuleDestroy, OnModuleInit, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';
import { ApiBearerAuth, ApiHeader, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUrl, Length, Max, MaxLength, Min } from 'class-validator';
import { AdminOnly, AuthUser, CurrentUser, Public } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
import { PageQueryDto, pageWindow, toPage } from '../../common/http/pagination';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { InventoryModule } from '../inventory/inventory.module';
import { InventoryService } from '../inventory/inventory.service';
import { OrdersModule } from '../orders/orders.module';
import { OrdersService } from '../orders/orders.service';
import { API_SCOPES, DevelopersService, WEBHOOK_EVENTS } from './developers.service';

class CreateKeyDto {
  @ApiProperty() @IsString() @Length(1, 60) name: string;
  @ApiProperty({ enum: API_SCOPES, isArray: true }) @IsArray() @ArrayMaxSize(10) @IsIn(API_SCOPES as unknown as string[], { each: true }) scopes: string[];
}

class CreateEndpointDto {
  @ApiProperty() @IsString() @MaxLength(500) url: string;
  @ApiProperty({ enum: WEBHOOK_EVENTS, isArray: true }) @IsArray() @ArrayMaxSize(10) @IsIn(WEBHOOK_EVENTS as unknown as string[], { each: true }) events: string[];
}

class UpdateEndpointDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional({ enum: WEBHOOK_EVENTS, isArray: true }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsIn(WEBHOOK_EVENTS as unknown as string[], { each: true }) events?: string[];
}

class ListQuery extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsISO8601() updatedSince?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded', 'partially_refunded']) status?: string;
}

class StockDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) stock: number;
}

class FulfilDto {
  @ApiProperty() @IsString() @Length(2, 60) carrier: string;
  @ApiProperty() @IsString() @Length(3, 80) trackingNumber: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_protocol: true, protocols: ['https', 'http'] }) trackingUrl?: string;
}

@ApiTags('admin:developers')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/developers')
export class AdminDevelopersController {
  constructor(private readonly developers: DevelopersService) {}

  @Get('keys')
  keys(@CurrentStore() store: StoreContext) {
    return this.developers.listKeys(store.id);
  }

  @Post('keys')
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  createKey(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Body() dto: CreateKeyDto) {
    return this.developers.createKey(store.id, user.id, dto.name, dto.scopes);
  }

  @Delete('keys/:id')
  @HttpCode(204)
  async revokeKey(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.developers.revokeKey(store.id, user.id, id);
  }

  @Get('webhooks')
  webhooks(@CurrentStore() store: StoreContext) {
    return this.developers.listEndpoints(store.id);
  }

  @Post('webhooks')
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  createWebhook(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Body() dto: CreateEndpointDto) {
    return this.developers.createEndpoint(store.id, user.id, dto.url, dto.events);
  }

  @Patch('webhooks/:id')
  updateWebhook(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEndpointDto) {
    return this.developers.updateEndpoint(store.id, user.id, id, dto);
  }

  @Delete('webhooks/:id')
  @HttpCode(204)
  async deleteWebhook(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.developers.deleteEndpoint(store.id, user.id, id);
  }

  @Get('webhooks/:id/deliveries')
  deliveries(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.developers.deliveries(store.id, id);
  }

  @Post('webhooks/:id/test')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  test(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.developers.sendTest(store.id, id);
  }

  @Post('deliveries/:id/retry')
  retry(@CurrentStore() store: StoreContext, @Param('id') id: string) {
    if (!/^\d{1,18}$/.test(id)) throw new BadRequestException('Invalid delivery');
    return this.developers.retry(store.id, id);
  }
}

const PRODUCT_FIELDS = `p.id, p.title, p.slug, p.status, p.price, p.compare_at_price, p.brand, p.tags, p.created_at, p.updated_at,
  (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'sku', v.sku, 'title', v.title, 'options', v.options, 'price', coalesce(v.price, p.price), 'stock', v.stock, 'is_active', v.is_active) order by v.position), '[]') from product_variants v where v.product_id = p.id) as variants,
  (select coalesce(jsonb_agg(i.url order by i.sort_order), '[]') from product_images i where i.product_id = p.id) as images`;

@ApiTags('public api v1')
@ApiHeader({ name: 'X-Api-Key', required: true, description: 'Create a key in your dashboard under Settings, Developers.' })
@Public()
@Throttle({ default: { limit: 120, ttl: 60_000 } })
@Controller('v1')
export class PublicApiController {
  constructor(
    private readonly developers: DevelopersService,
    private readonly db: DatabaseService,
    private readonly inventory: InventoryService,
    private readonly orders: OrdersService,
  ) {}

  @Get('products')
  async products(@Headers('x-api-key') key: string | undefined, @Query() query: ListQuery) {
    const { storeId } = await this.developers.authenticate(key, 'read_products');
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select ${PRODUCT_FIELDS}, count(*) over() as total_count from products p
       where p.store_id = $1 and ($2::text is null or p.title ilike $2 or p.slug ilike $2) and ($3::timestamptz is null or p.updated_at >= $3)
       order by p.updated_at desc limit $4 offset $5`,
      [storeId, query.q ? `%${query.q}%` : null, query.updatedSince ?? null, limit, offset],
    );
    return toPage(rows as { total_count?: number }[], query);
  }

  @Get('products/:id')
  async product(@Headers('x-api-key') key: string | undefined, @Param('id', ParseUUIDPipe) id: string) {
    const { storeId } = await this.developers.authenticate(key, 'read_products');
    return this.db.one(`select ${PRODUCT_FIELDS} from products p where p.id = $1 and p.store_id = $2`, [id, storeId], 'Product');
  }

  @Patch('variants/:id/stock')
  async stock(@Headers('x-api-key') key: string | undefined, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StockDto) {
    const { storeId } = await this.developers.authenticate(key, 'write_inventory');
    await this.inventory.set(storeId, id, dto.stock, 'api', null);
    return this.db.one(`select id, sku, stock from product_variants where id = $1 and store_id = $2`, [id, storeId], 'Variant');
  }

  @Get('orders')
  async orderList(@Headers('x-api-key') key: string | undefined, @Query() query: ListQuery) {
    const { storeId } = await this.developers.authenticate(key, 'read_orders');
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select o.id, o.number, o.status, o.payment_status, o.fulfillment_status, o.email, o.currency, o.total, o.placed_at, o.updated_at, count(*) over() as total_count
       from orders o where o.store_id = $1 and ($2::text is null or o.status = $2::order_status) and ($3::timestamptz is null or o.updated_at >= $3)
       order by o.placed_at desc limit $4 offset $5`,
      [storeId, query.status ?? null, query.updatedSince ?? null, limit, offset],
    );
    return toPage(rows as { total_count?: number }[], query);
  }

  @Get('orders/:id')
  async order(@Headers('x-api-key') key: string | undefined, @Param('id', ParseUUIDPipe) id: string) {
    const { storeId } = await this.developers.authenticate(key, 'read_orders');
    await this.db.one(`select id from orders where id = $1 and store_id = $2`, [id, storeId], 'Order');
    return (await this.developers.orderPayload(this.db, id)).data;
  }

  @Post('orders/:id/fulfil')
  async fulfil(@Headers('x-api-key') key: string | undefined, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FulfilDto) {
    const { storeId } = await this.developers.authenticate(key, 'write_orders');
    await this.db.one(`select id from orders where id = $1 and store_id = $2`, [id, storeId], 'Order');
    await this.orders.ship(id, dto, null);
    return (await this.developers.orderPayload(this.db, id)).data;
  }
}

@Module({
  imports: [InventoryModule, OrdersModule],
  controllers: [AdminDevelopersController, PublicApiController],
})
export class DevelopersModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Webhooks');
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly developers: DevelopersService,
    private readonly config: AppConfig,
  ) {}

  onModuleInit() {
    if (this.config.env.NODE_ENV === 'test' || this.config.env.SERVERLESS) return;
    this.timer = setInterval(() => {
      this.developers.processDeliveries().catch((e: Error) => this.logger.warn(`Webhook delivery run failed: ${e.message}`));
    }, 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
