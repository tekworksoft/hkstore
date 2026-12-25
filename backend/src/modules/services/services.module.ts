import { BadRequestException, Body, Controller, Get, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsIn, IsOptional, IsString, Length, MaxLength, ValidateIf } from 'class-validator';
import { Request } from 'express';
import { AuditService } from '../../common/audit/audit.service';
import { AdminOnly, AuthUser, CurrentUser, OptionalAuth, StaffOnly, SuperAdminOnly } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
import { pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';
import { clientIp } from '../../common/http/request-context';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { formatMoney } from '../../common/utils/money';
import { AppConfig } from '../../config/app-config';
import { PlatformSettingsService } from '../content/settings.service';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface ServicePackage {
  id: string;
  name: string;
  price: number;
  period: string;
  description?: string;
  features?: string[];
  popular?: boolean;
  hidden?: boolean;
}

export const SERVICE_STATUSES = ['new', 'contacted', 'in_progress', 'active', 'done', 'cancelled'] as const;

class ServiceRequestDto {
  @ApiProperty() @IsString() @Length(1, 40) packageId: string;
  @ApiProperty() @IsString() @Length(2, 80) contactName: string;
  @ApiProperty() @IsString() @Length(7, 30) phone: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== '') @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) storeLink?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) message?: string;
}

class ServiceRequestQuery extends PageQueryDto {
  @ApiPropertyOptional({ enum: SERVICE_STATUSES }) @IsOptional() @IsIn(SERVICE_STATUSES) status?: string;
}

class UpdateServiceRequestDto {
  @ApiPropertyOptional({ enum: SERVICE_STATUSES }) @IsOptional() @IsIn(SERVICE_STATUSES) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}

@Injectable()
export class ServicesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly platformSettings: PlatformSettingsService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly config: AppConfig,
  ) {}

  async catalogue() {
    const value = await this.platformSettings.get<{ show?: boolean; title?: string; text?: string; packages?: ServicePackage[] }>('services', {});
    return { show: value.show !== false, title: value.title ?? '', text: value.text ?? '', packages: (value.packages ?? []).filter((p) => !p.hidden) };
  }

  priceLabel(p: ServicePackage) {
    return `${formatMoney(Number(p.price), 'PKR', 'en-PK')} ${p.period ?? ''}`.trim();
  }

  async request(dto: ServiceRequestDto, user: AuthUser | undefined, store: StoreContext | null, ip: string | null) {
    const { packages } = await this.catalogue();
    const pkg = packages.find((p) => p.id === dto.packageId);
    if (!pkg) throw new BadRequestException('Choose one of the listed services.');
    const storeLink = dto.storeLink?.trim() || (store ? this.config.storeUrl({ slug: store.slug }) : null);
    const row = await this.db.transaction(async (tx) => {
      const created = await tx.one(
        `insert into service_requests (store_id, user_id, package_id, package_name, price, contact_name, phone, email, store_link, message)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning *`,
        [store?.id ?? null, user?.id ?? null, pkg.id, pkg.name, this.priceLabel(pkg), dto.contactName.trim(), dto.phone.trim(), dto.email?.trim() || user?.email || null, storeLink, dto.message?.trim() || null],
      );
      const payload = {
        packageName: pkg.name, price: this.priceLabel(pkg), contactName: created.contact_name, phone: created.phone, email: created.email ?? 'not given',
        storeLink: storeLink ?? 'not given', message: created.message ?? 'No message', reviewUrl: `${this.config.platformUrl}/platform/services`,
      };
      await this.email.notifyPlatform('platform_service_request', payload, tx);
      if (created.email) await this.email.enqueue('service_request_received', { email: created.email, name: created.contact_name }, payload, tx, null);
      await this.notifications.notify({ audience: 'platform', type: 'service_request', title: `Service request: ${pkg.name}`, body: `${created.contact_name} · ${created.phone}`, link: '/platform/services' }, tx);
      return created;
    });
    await this.audit.log({ storeId: store?.id ?? null, actorId: user?.id ?? null, action: 'service_request', entity: 'ServiceRequest', entityId: row.id, data: { package: pkg.id }, ip });
    return row;
  }

  forStore(storeId: string) {
    return this.db.many(`select id, package_name, price, status, created_at, updated_at from service_requests where store_id = $1 order by created_at desc limit 20`, [storeId]);
  }

  async list(query: ServiceRequestQuery) {
    const params: unknown[] = [];
    const where: string[] = [];
    if (query.status) {
      params.push(query.status);
      where.push(`r.status = $${params.length}`);
    }
    if (query.q) {
      params.push(`%${query.q}%`);
      where.push(`(r.contact_name ilike $${params.length} or r.phone ilike $${params.length} or r.email ilike $${params.length} or r.package_name ilike $${params.length} or coalesce(s.name, '') ilike $${params.length})`);
    }
    const { limit, offset } = pageWindow(query);
    params.push(limit, offset);
    const rows = await this.db.many(
      `select r.*, s.name as store_name, s.slug::text as store_slug, count(*) over() as total_count
       from service_requests r left join stores s on s.id = r.store_id
       ${where.length ? `where ${where.join(' and ')}` : ''}
       order by (r.status = 'new') desc, r.created_at desc limit $${params.length - 1} offset $${params.length}`,
      params,
    );
    return toPage(rows, query);
  }

  async update(id: string, dto: UpdateServiceRequestDto, actor: AuthUser) {
    const row = await this.db.one(
      `update service_requests set status = coalesce($2, status), notes = case when $3 then $4 else notes end where id = $1 returning *`,
      [id, dto.status ?? null, dto.notes !== undefined, dto.notes ?? null],
      'Service request',
    );
    await this.audit.log({ actorId: actor.id, action: 'service_request_update', entity: 'ServiceRequest', entityId: id, data: dto });
    return row;
  }

  async counts() {
    return this.db.one(`select count(*) filter (where status = 'new')::int as new, count(*) filter (where status in ('contacted', 'in_progress', 'active'))::int as open from service_requests`);
  }
}

@ApiTags('platform:services')
@Controller('platform')
export class PublicServicesController {
  constructor(private readonly services: ServicesService) {}

  @OptionalAuth()
  @Get('services')
  catalogue() {
    return this.services.catalogue();
  }

  @OptionalAuth()
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @Post('service-requests')
  async request(@Body() dto: ServiceRequestDto, @CurrentUser() user: AuthUser | undefined, @Req() req: Request) {
    const row = await this.services.request(dto, user, null, clientIp(req));
    return { id: row.id, status: row.status };
  }
}

@ApiTags('admin:services')
@ApiBearerAuth()
@StaffOnly()
@Controller('admin/services')
export class StoreServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  async overview(@CurrentStore() store: StoreContext) {
    const [catalogue, requests] = await Promise.all([this.services.catalogue(), this.services.forStore(store.id)]);
    return { ...catalogue, requests };
  }

  @Post()
  @AdminOnly()
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  async request(@CurrentStore() store: StoreContext, @Body() dto: ServiceRequestDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    const row = await this.services.request(dto, user, store, clientIp(req));
    return { id: row.id, status: row.status };
  }
}

@ApiTags('platform:services')
@ApiBearerAuth()
@SuperAdminOnly()
@Controller('platform/admin/service-requests')
export class PlatformServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  list(@Query() query: ServiceRequestQuery) {
    return this.services.list(query);
  }

  @Get('counts')
  counts() {
    return this.services.counts();
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateServiceRequestDto, @CurrentUser() user: AuthUser) {
    return this.services.update(id, dto, user);
  }
}

@Module({ controllers: [PublicServicesController, StoreServicesController, PlatformServicesController], providers: [ServicesService] })
export class ServicesModule {}
