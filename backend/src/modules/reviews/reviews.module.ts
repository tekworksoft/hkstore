import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { Request } from 'express';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser, CurrentUser, StaffOnly, InArea } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
import { QueryBuilder } from '../../common/database/sql';
import { pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';
import { clientIp } from '../../common/http/request-context';
import { CurrentStore, StoreContext } from '../../common/store/store-context';

class CreateReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) rating: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(0, 4000) body?: string;
}

class ReviewQuery extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['pending', 'approved', 'rejected']) status?: string;
}

class ModerateDto {
  @ApiProperty() @IsIn(['pending', 'approved', 'rejected']) status: string;
}

@Injectable()
export class ReviewsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async create(storeId: string, user: AuthUser, productId: string, dto: CreateReviewDto) {
    await this.db.one(`select id from products where id = $1 and status = 'active' and store_id = $2`, [productId, storeId], 'Product');
    const verified = await this.db.maybeOne(
      `select 1 from order_items i join orders o on o.id = i.order_id
       where i.product_id = $1 and o.user_id = $2 and o.payment_status in ('paid', 'partially_refunded') limit 1`,
      [productId, user.id],
    );
    return this.db.one(
      `insert into reviews (store_id, product_id, user_id, rating, title, body, is_verified_purchase, status) values ($7, $1, $2, $3, $4, $5, $6, 'pending')
       on conflict (product_id, user_id) do update set rating = excluded.rating, title = excluded.title, body = excluded.body, status = 'pending'
       returning id, rating, title, body, status, is_verified_purchase, created_at`,
      [productId, user.id, dto.rating, dto.title?.trim() || null, dto.body?.trim() || null, Boolean(verified), storeId],
    );
  }

  mine(user: AuthUser, productId: string) {
    return this.db.maybeOne(`select id, rating, title, body, status from reviews where product_id = $1 and user_id = $2`, [productId, user.id]);
  }

  async list(storeId: string, query: ReviewQuery) {
    const qb = new QueryBuilder().where(`r.store_id = ?`, storeId);
    qb.whereIf(query.status, `r.status = ?::review_status`);
    if (query.q) qb.where(`(p.title ilike ? or r.body ilike ? or pr.email ilike ?)`, `%${query.q}%`, `%${query.q}%`, `%${query.q}%`);
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select r.*, p.title as product_title, p.slug as product_slug, pr.email as author_email, pr.full_name as author_name, count(*) over() as total_count
       from reviews r join products p on p.id = r.product_id join profiles pr on pr.id = r.user_id
       ${qb.whereSql} order by r.created_at desc limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows, query);
  }

  async moderate(storeId: string, id: string, status: string, actor: AuthUser, ip: string | null) {
    const row = await this.db.one(`update reviews set status = $2::review_status where id = $1 and store_id = $3 returning *`, [id, status, storeId], 'Review');
    await this.audit.log({ storeId, actorId: actor.id, action: `review_${status}`, entity: 'Review', entityId: id, ip });
    return row;
  }

  async remove(storeId: string, id: string, actor: AuthUser, ip: string | null) {
    await this.db.one(`delete from reviews where id = $1 and store_id = $2 returning id`, [id, storeId], 'Review');
    await this.audit.log({ storeId, actorId: actor.id, action: 'delete', entity: 'Review', entityId: id, ip });
  }
}

@ApiTags('reviews')
@ApiBearerAuth()
@Controller('catalog/products/:productId/reviews')
export class CustomerReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get('mine')
  mine(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Param('productId', ParseUUIDPipe) productId: string) {
    return this.reviews.mine(user, productId);
  }

  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  create(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Param('productId', ParseUUIDPipe) productId: string, @Body() dto: CreateReviewDto) {
    return this.reviews.create(store.id, user, productId, dto);
  }
}

@ApiTags('admin:reviews')
@ApiBearerAuth()
@StaffOnly()
@InArea('products')
@Controller('admin/reviews')
export class AdminReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  list(@CurrentStore() store: StoreContext, @Query() query: ReviewQuery) {
    return this.reviews.list(store.id, query);
  }

  @Patch(':id')
  moderate(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ModerateDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.reviews.moderate(store.id, id, dto.status, user, clientIp(req));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Req() req: Request) {
    await this.reviews.remove(store.id, id, user, clientIp(req));
  }
}

@Module({ controllers: [CustomerReviewsController, AdminReviewsController], providers: [ReviewsService] })
export class ReviewsModule {}
