import { BadRequestException, Body, Controller, Get, Header, Module, Param, ParseUUIDPipe, Post, Put, Query, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsIn, IsObject, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { Request } from 'express';
import { memoryStorage } from 'multer';
import { AuditService } from '../../common/audit/audit.service';
import { AdminOnly, AuthUser, CurrentUser, Public, StaffOnly, SuperAdminOnly } from '../../common/auth/auth.decorators';
import { CurrentStore, StoreContext, StoreResolver } from '../../common/store/store-context';
import { DatabaseService } from '../../common/database/database.service';
import { PageQueryDto, toPage } from '../../common/http/pagination';
import { clientIp } from '../../common/http/request-context';
import { CatalogModule } from '../catalog/catalog.module';
import { CatalogService } from '../catalog/catalog.service';
import { BrevoClient } from '../email/brevo.client';
import { addressBlock, itemsTable, orderProgress, summaryTable } from '../email/email-layout';
import { EmailService } from '../email/email.service';
import { MAX_UPLOAD_BYTES, StorageService } from '../media/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from './settings.service';

class SettingDto {
  @ApiProperty({ type: Object }) @IsObject() value: Record<string, unknown>;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPublic?: boolean;
}

class TemplateDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 200) subject?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50000) html?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

class TestEmailDto {
  @ApiProperty() @IsEmail() to: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 200) subject?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50000) html?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) template?: string;
}

class DraftDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 200) subject?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50000) html?: string;
}

export class OutboxQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['queued', 'sending', 'sent', 'failed', 'dead']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) template?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() storeId?: string;
}

const SETTING_KEY = /^[a-z][a-z0-9_]{1,40}$/;

const SAMPLE_PAYLOAD = {
  name: 'Tom', customerName: 'Tom Khan', orderNumber: 1042, total: 'Rs 7,450', amount: 'Rs 2,500', statusLabel: 'confirmed',
  message: 'Good news! We have confirmed your order and are packing it now.', placedAt: '24 December 2026', paymentMethod: 'Cash on delivery',
  carrier: 'TCS', trackingNumber: 'TCS77810342', trackingUrl: '#', orderUrl: '#', cartUrl: '#', adminUrl: '#', subject: 'Question about sizing',
  email: 'tom@example.com', phone: '+92 300 1234567', sku: 'KRT-LWN-BLU-M', title: 'Lawn kurta (Blue, M)', stock: 3,
  storeSlug: 'sample-store', storeName: 'Sample Store', planName: 'Growth', method: 'Easypaisa', reference: 'TX12345', ownerEmail: 'owner@example.com',
  storefrontUrl: 'https://sample-store.storekholo.pk', reviewUrl: '#', dashboardUrl: '#', billingUrl: '#', periodEnd: '31 January 2027',
  note: 'The amount did not match the plan price.', reason: 'Your plan has ended.',
  nextStep: 'Choose how to pay for your plan and upload the receipt. We open your store as soon as we verify it.',
  domain: 'www.example.pk', domainUrl: '#', roleLabel: 'staff member', addedBy: 'owner@example.com',
  itemsTable: itemsTable([
    { title: 'Lawn kurta', variantTitle: 'Blue / M', quantity: 2, total: 'Rs 5,000' },
    { title: 'Embroidered dupatta', variantTitle: null, quantity: 1, total: 'Rs 2,200' },
  ]),
  summaryTable: summaryTable([
    { label: 'Subtotal', value: 'Rs 7,200' },
    { label: 'Shipping · Standard delivery', value: 'Rs 250' },
    { label: 'Total', value: 'Rs 7,450', total: true },
  ]),
  shippingAddress: addressBlock({ fullName: 'Tom Khan', line1: 'House 12, Street 4, Gulberg III', city: 'Lahore', postalCode: '54000', country: 'Pakistan', phone: '+92 300 1234567' }),
  progress: orderProgress('confirmed'),
};

const SAMPLE_STATUS: Record<string, string> = { order_shipped: 'shipped', order_confirmation: 'pending', payment_confirmation: 'confirmed' };

function samplePayload(key: string) {
  const status = SAMPLE_STATUS[key] ?? 'confirmed';
  return { ...SAMPLE_PAYLOAD, progress: orderProgress(status) };
}

@ApiTags('store')
@Public()
@Controller('store')
export class StoreController {
  constructor(
    private readonly settings: SettingsService,
    private readonly catalog: CatalogService,
    private readonly db: DatabaseService,
  ) {}

  @Get('bootstrap')
  @Header('Cache-Control', 'private, no-cache')
  async bootstrap(@CurrentStore() store: StoreContext) {
    const [settings, banners, categories, collections] = await Promise.all([
      this.settings.publicSettings(store.id),
      this.db.many(
        `select id, title, subtitle, image_url, link_url, cta_label, placement, theme from banners
         where store_id = $1 and is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
         order by placement, sort_order`,
        [store.id],
      ),
      this.catalog.categories(store.id),
      this.catalog.collections(store.id),
    ]);
    const info = (settings.store ?? {}) as Record<string, unknown>;
    return {
      store: { id: store.id, slug: store.slug, name: store.name, status: store.status },
      settings: { ...settings, store: { ...info, name: info.name ?? store.name, currency: store.currency } },
      banners,
      categories,
      collections,
    };
  }
}

@ApiTags('admin:content')
@ApiBearerAuth()
@StaffOnly()
@Controller('admin')
export class AdminContentController {
  constructor(
    private readonly settings: SettingsService,
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
    private readonly brevo: BrevoClient,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly resolver: StoreResolver,
  ) {}

  @Get('settings')
  all(@CurrentStore() store: StoreContext) {
    return this.settings.all(store.id);
  }

  @Put('settings/:key')
  @AdminOnly()
  async set(@CurrentStore() store: StoreContext, @Param('key') key: string, @Body() dto: SettingDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    if (!SETTING_KEY.test(key)) throw new BadRequestException('Invalid setting key');
    const row = await this.db.transaction(async (tx) => {
      const saved = await this.settings.set(store.id, key, dto.value, dto.isPublic, tx);
      if (key === 'store') {
        const value = dto.value as { name?: string; currency?: string };
        await tx.exec(
          `update stores set name = coalesce(nullif($2, ''), name), currency = coalesce(case when $3 ~ '^[A-Z]{3}$' then $3 end, currency) where id = $1`,
          [store.id, value.name?.trim() ?? null, value.currency?.trim().toUpperCase() ?? null],
        );
      }
      return saved;
    });
    this.resolver.invalidate();
    await this.audit.log({ storeId: store.id, actorId: user.id, action: 'update', entity: 'Setting', entityId: key, ip: clientIp(req) });
    return row;
  }

  @Get('email-templates')
  templates() {
    return this.db.many(`select key, name, subject, html, is_active, updated_at from email_templates where key not like 'platform_%' order by name`);
  }

  @Get('email-templates/:key/preview')
  async preview(@CurrentStore() store: StoreContext, @Param('key') key: string) {
    const { subject, html } = await this.email.render(key, samplePayload(key), store.id);
    return { subject, html };
  }

  @Post('email-templates/:key/test')
  @AdminOnly()
  test(@CurrentStore() store: StoreContext, @Param('key') key: string, @Body() dto: TestEmailDto) {
    return this.email.sendTest(dto.to, store.id, key, samplePayload(key));
  }

  @Get('email-outbox')
  outbox(@CurrentStore() store: StoreContext, @Query() query: OutboxQueryDto) {
    return this.email.outbox(query, store.id);
  }

  @Post('email-outbox/:id/retry')
  @AdminOnly()
  async retryEmail(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.email.retry(id, store.id);
    return { ok: true };
  }

  @Get('setup')
  async setup(@CurrentStore() store: StoreContext) {
    const row = await this.db.one<Record<string, any>>(
      `select s.status::text as status, s.slug::text as slug, s.custom_domain::text as custom_domain, s.domain_status::text as domain_status,
         (select count(*)::int from products where store_id = s.id and status = 'active') as active_products,
         (select count(*)::int from products where store_id = s.id) as products,
         (select count(*)::int from shipping_methods where store_id = s.id and is_active and (updated_at > created_at + interval '1 second' or rate > 0)) as shipping_reviewed,
         (select count(*)::int from shipping_methods where store_id = s.id) as shipping_methods,
         (select count(*)::int from orders where store_id = s.id) as orders,
         (select count(*)::int from categories where store_id = s.id) as categories
       from stores s where s.id = $1`,
      [store.id],
    );
    const info = (await this.settings.store(store.id)) as Record<string, any>;
    const branded = Boolean(info.logoUrl || info.primaryColor);
    const steps = [
      { id: 'plan', done: row.status === 'active', title: 'Open your store', body: row.status === 'pending_review' ? 'We are checking your payment receipt. This usually takes a few hours.' : 'Pay for your plan and upload the receipt. We open your store after checking it.', to: '/admin/billing', action: row.status === 'pending_review' ? 'View payment' : 'Pay for plan' },
      { id: 'branding', done: branded, title: 'Add your logo and colour', body: 'Upload your logo and pick a colour so the store, invoices and emails look like your brand.', to: '/admin/settings?tab=branding', action: 'Open branding' },
      { id: 'category', done: row.categories > 0, title: 'Create a category', body: 'Group products into shelves like Women, Men or Kids so shoppers find things fast.', to: '/admin/categories', action: 'Add category' },
      { id: 'product', done: row.active_products > 0, title: 'Add your first product', body: row.products > 0 ? 'You have a draft. Set its status to Active so shoppers can buy it.' : 'Add a photo, price and stock. Use sizes or colours if the product comes in options.', to: '/admin/products/new', action: row.products > 0 ? 'Review products' : 'Add product' },
      { id: 'shipping', done: row.shipping_reviewed > 0, title: 'Set your delivery charges', body: 'We added “Standard delivery” for free. Set your real rate, for example Rs 250, and a free-delivery amount if you like.', to: '/admin/shipping', action: 'Set delivery' },
      { id: 'order', done: row.orders > 0, title: 'Get your first order', body: 'Share your store link on WhatsApp, Instagram and Facebook. You get an email for every order.', to: '/admin/orders', action: 'View orders' },
    ];
    return { steps, done: steps.filter((s) => s.done).length, total: steps.length, slug: row.slug };
  }

  @Get('email-status')
  async emailStatus() {
    const status = await this.email.status();
    const sending = status.workerEnabled && status.provider === 'brevo';
    return { sending, problems: sending ? [] : ['Emails are not being delivered right now because the platform email service is not set up yet. The platform team can see this in their dashboard.'] };
  }

  @Post('media')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  async upload(@CurrentStore() store: StoreContext, @UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Attach an image file.');
    return this.storage.storeImage('store-media', `stores/${store.id}/content`, file);
  }

  @Get('notifications')
  adminNotifications(@CurrentStore() store: StoreContext, @Query() query: PageQueryDto) {
    return this.notifications.list('admin', store.id, null, query);
  }

  @Post('notifications/read')
  async readAll(@CurrentStore() store: StoreContext) {
    await this.notifications.markRead('admin', store.id, null);
    return { ok: true };
  }

  @Get('audit-logs')
  @AdminOnly()
  async auditLogs(@CurrentStore() store: StoreContext, @Query() query: PageQueryDto) {
    const pageSize = query.pageSize ?? 50;
    const offset = ((query.page ?? 1) - 1) * pageSize;
    const rows = await this.db.many(
      `select a.id, a.action, a.entity, a.entity_id, a.data, a.ip::text as ip, a.created_at, pr.email as actor_email, count(*) over() as total_count
       from audit_logs a left join profiles pr on pr.id = a.actor_id
       where a.store_id = $4 and ($1::text is null or a.entity ilike $1 or a.action ilike $1 or pr.email ilike $1)
       order by a.created_at desc limit $2 offset $3`,
      [query.q ? `%${query.q}%` : null, pageSize, offset, store.id],
    );
    return toPage(rows, { page: query.page ?? 1, pageSize });
  }
}

@ApiTags('platform:email')
@ApiBearerAuth()
@SuperAdminOnly()
@Controller('platform/email-templates')
export class PlatformEmailController {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  @Get()
  templates() {
    return this.db.many(`select key, name, subject, html, is_active, updated_at from email_templates order by key like 'platform_%' desc, name`);
  }

  @Put(':key')
  async update(@Param('key') key: string, @Body() dto: TemplateDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    const row = await this.db.one(
      `update email_templates set subject = coalesce($2, subject), html = coalesce($3, html), is_active = coalesce($4, is_active), updated_at = now()
       where key = $1 returning *`,
      [key, dto.subject ?? null, dto.html ?? null, dto.isActive ?? null],
      'Template',
    );
    await this.audit.log({ actorId: user.id, action: 'update', entity: 'EmailTemplate', entityId: key, ip: clientIp(req) });
    return row;
  }

  @Get(':key/preview')
  async preview(@Param('key') key: string) {
    return this.email.render(key, samplePayload(key), null);
  }

  @Post(':key/preview')
  async previewDraft(@Param('key') key: string, @Body() dto: DraftDto) {
    const { subject, html } = await this.email.render(key, samplePayload(key), null, dto);
    return { subject, html };
  }

  @Post(':key/test')
  test(@Param('key') key: string, @Body() dto: TestEmailDto) {
    return this.email.sendTest(dto.to, null, key, samplePayload(key), { subject: dto.subject, html: dto.html });
  }
}

@ApiTags('platform:email')
@ApiBearerAuth()
@SuperAdminOnly()
@Controller('platform/admin/email')
export class PlatformEmailDeliveryController {
  constructor(private readonly email: EmailService) {}

  @Get('status')
  status() {
    return this.email.status();
  }

  @Get('outbox')
  outbox(@Query() query: OutboxQueryDto) {
    return this.email.outbox(query, null);
  }

  @Post('outbox/:id/retry')
  async retry(@Param('id', ParseUUIDPipe) id: string) {
    await this.email.retry(id, null);
    return { ok: true };
  }

  @Post('process')
  async process() {
    return { processed: await this.email.processOutbox() };
  }

  @Post('test')
  test(@Body() dto: TestEmailDto) {
    return this.email.sendTest(dto.to, null, dto.template || 'order_confirmation', samplePayload(dto.template || 'order_confirmation'));
  }
}

@Module({ imports: [CatalogModule], controllers: [StoreController, AdminContentController, PlatformEmailController, PlatformEmailDeliveryController] })
export class ContentModule {}
