import { BadRequestException, Body, Controller, Get, Header, Module, Param, Post, Put, Query, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsObject, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { Request } from 'express';
import { memoryStorage } from 'multer';
import { AuditService } from '../../common/audit/audit.service';
import { AdminOnly, AuthUser, CurrentUser, Public, StaffOnly } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
import { PageQueryDto, toPage } from '../../common/http/pagination';
import { clientIp } from '../../common/http/request-context';
import { CatalogModule } from '../catalog/catalog.module';
import { CatalogService } from '../catalog/catalog.service';
import { BrevoClient } from '../email/brevo.client';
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
}

const SETTING_KEY = /^[a-z][a-z0-9_]{1,40}$/;

const SAMPLE_PAYLOAD = {
  name: 'Alex', orderNumber: 100042, total: '$148.00', amount: '$48.00', statusLabel: 'shipped', message: 'Thanks for shopping with us.',
  carrier: 'UPS', trackingNumber: '1Z999AA10123456784', trackingUrl: '#', orderUrl: '#', adminUrl: '#', subject: 'Question about sizing',
  email: 'alex@example.com', sku: 'SKU-001', title: 'Sample product', stock: 3,
  itemsTable: '<table class="items"><tr><td>Merino Crew Sweater × 1</td><td class="r">$145.00</td></tr></table>',
};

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
  @Header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600')
  async bootstrap() {
    const [settings, banners, categories, collections] = await Promise.all([
      this.settings.publicSettings(),
      this.db.many(
        `select id, title, subtitle, image_url, link_url, cta_label, placement, theme from banners
         where is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
         order by placement, sort_order`,
      ),
      this.catalog.categories(),
      this.catalog.collections(),
    ]);
    return { settings, banners, categories, collections };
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
  ) {}

  @Get('settings')
  all() {
    return this.settings.all();
  }

  @Put('settings/:key')
  @AdminOnly()
  async set(@Param('key') key: string, @Body() dto: SettingDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    if (!SETTING_KEY.test(key)) throw new BadRequestException('Invalid setting key');
    const row = await this.settings.set(key, dto.value, dto.isPublic);
    await this.audit.log({ actorId: user.id, action: 'update', entity: 'Setting', entityId: key, ip: clientIp(req) });
    return row;
  }

  @Get('email-templates')
  templates() {
    return this.db.many(`select key, name, subject, html, is_active, updated_at from email_templates order by name`);
  }

  @Put('email-templates/:key')
  @AdminOnly()
  async updateTemplate(@Param('key') key: string, @Body() dto: TemplateDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    const row = await this.db.one(
      `update email_templates set subject = coalesce($2, subject), html = coalesce($3, html), is_active = coalesce($4, is_active), updated_at = now()
       where key = $1 returning *`,
      [key, dto.subject ?? null, dto.html ?? null, dto.isActive ?? null],
      'Template',
    );
    await this.audit.log({ actorId: user.id, action: 'update', entity: 'EmailTemplate', entityId: key, ip: clientIp(req) });
    return row;
  }

  @Get('email-templates/:key/preview')
  async preview(@Param('key') key: string) {
    const { subject, html } = await this.email.render(key, SAMPLE_PAYLOAD);
    return { subject, html };
  }

  @Post('email-templates/:key/test')
  @AdminOnly()
  async test(@Param('key') key: string, @Body() dto: TestEmailDto) {
    const { subject, html } = await this.email.render(key, SAMPLE_PAYLOAD);
    const messageId = await this.brevo.send({ to: { email: dto.to }, subject: `[Test] ${subject}`, html });
    return { sent: true, messageId, delivery: this.brevo.enabled ? 'brevo' : 'log-only' };
  }

  @Get('email-outbox')
  outbox(@Query() query: PageQueryDto) {
    const limit = Math.min(query.pageSize ?? 50, 100);
    return this.db.many(
      `select id, to_email, template_key, status, attempts, last_error, send_after, sent_at, created_at from email_outbox order by created_at desc limit $1`,
      [limit],
    );
  }

  @Post('media')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  async upload(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Attach an image file.');
    return this.storage.storeImage('store-media', 'content', file);
  }

  @Get('notifications')
  adminNotifications(@Query() query: PageQueryDto) {
    return this.notifications.listForUser(null, 'admin', query);
  }

  @Post('notifications/read')
  async readAll() {
    await this.notifications.markRead(null, 'admin');
    return { ok: true };
  }

  @Get('audit-logs')
  @AdminOnly()
  async auditLogs(@Query() query: PageQueryDto) {
    const pageSize = query.pageSize ?? 50;
    const offset = ((query.page ?? 1) - 1) * pageSize;
    const rows = await this.db.many(
      `select a.id, a.action, a.entity, a.entity_id, a.data, a.ip::text as ip, a.created_at, pr.email as actor_email, count(*) over() as total_count
       from audit_logs a left join profiles pr on pr.id = a.actor_id
       where ($1::text is null or a.entity ilike $1 or a.action ilike $1 or pr.email ilike $1)
       order by a.created_at desc limit $2 offset $3`,
      [query.q ? `%${query.q}%` : null, pageSize, offset],
    );
    return toPage(rows, { page: query.page ?? 1, pageSize });
  }
}

@Module({ imports: [CatalogModule], controllers: [StoreController, AdminContentController] })
export class ContentModule {}
