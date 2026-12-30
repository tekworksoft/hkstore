import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DatabaseService, Tx } from '../../common/database/database.service';
import { orderBy, pageWindow, toPage } from '../../common/http/pagination';
import { renderTemplate } from '../../common/utils/text';
import { AppConfig } from '../../config/app-config';
import { PlatformSettingsService, SettingsService } from '../content/settings.service';
import { BrevoClient, EmailDeliveryError, explainBrevoError } from './brevo.client';
import { EmailBrand, emailLayout } from './email-layout';

const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 20;
const POLL_MS = 15_000;

export type TemplateKey =
  | 'welcome' | 'order_confirmation' | 'payment_confirmation' | 'payment_failed' | 'order_status' | 'order_shipped'
  | 'refund_issued' | 'support_received' | 'support_reply' | 'admin_new_order' | 'admin_support' | 'low_stock'
  | 'platform_payment_submitted' | 'platform_payment_approved' | 'platform_payment_rejected' | 'platform_store_suspended' | 'platform_store_expiring'
  | 'cart_reminder' | 'platform_store_created' | 'platform_new_store' | 'platform_domain_active' | 'team_added' | 'platform_service_request' | 'service_request_received';

interface OutboxRow {
  id: string;
  to_email: string;
  to_name: string | null;
  template_key: string;
  store_id: string | null;
  payload: Record<string, unknown>;
  attempts: number;
}

@Injectable()
export class EmailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly db: DatabaseService,
    private readonly brevo: BrevoClient,
    private readonly settings: SettingsService,
    private readonly platform: PlatformSettingsService,
    private readonly config: AppConfig,
  ) {}

  private kickTimer?: NodeJS.Timeout;

  onModuleInit() {
    if (this.config.env.NODE_ENV === 'test') return;
    if (this.config.env.SERVERLESS) return;
    if (!this.config.env.EMAIL_WORKER_ENABLED) {
      this.logger.warn('EMAIL_WORKER_ENABLED is false: emails are queued but not sent. Set EMAIL_WORKER_ENABLED=true to send them.');
      return;
    }
    if (!this.brevo.enabled) this.logger.warn('BREVO_API_KEY is not set: emails are only written to this log, not delivered.');
    this.timer = setInterval(() => void this.processOutbox(), POLL_MS);
    this.timer.unref();
  }

  private kick() {
    if (!this.config.env.EMAIL_WORKER_ENABLED || this.config.env.NODE_ENV === 'test' || this.config.env.SERVERLESS || this.kickTimer) return;
    this.kickTimer = setTimeout(() => {
      this.kickTimer = undefined;
      void this.processOutbox();
    }, 2_000);
    this.kickTimer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.kickTimer) clearTimeout(this.kickTimer);
  }

  async enqueue(template: TemplateKey, to: { email: string; name?: string | null }, payload: Record<string, unknown> = {}, tx: Tx = this.db, storeId: string | null = null) {
    await tx.exec(`insert into email_outbox (store_id, to_email, to_name, template_key, payload) values ($1, $2, $3, $4, $5)`, [
      storeId, to.email, to.name ?? null, template, JSON.stringify(payload),
    ]);
    this.kick();
  }

  async notifyStoreAdmins(storeId: string, template: TemplateKey, payload: Record<string, unknown>, tx: Tx = this.db) {
    const store = await tx.one<{ slug: string; owner_email: string | null }>(
      `select s.slug::text as slug, p.email::text as owner_email from stores s left join profiles p on p.id = s.owner_id where s.id = $1`,
      [storeId],
    );
    const settings = await this.settings.get<{ lowStockAlertEmail?: string }>(storeId, 'checkout');
    const email = settings.lowStockAlertEmail || store.owner_email;
    if (email) await this.enqueue(template, { email }, { adminUrl: this.config.dashboardUrl(store.slug), ...payload }, tx, storeId);
  }

  async notifyPlatform(template: TemplateKey, payload: Record<string, unknown>, tx: Tx = this.db) {
    const configured = this.config.env.ADMIN_NOTIFICATION_EMAIL;
    const recipients = configured
      ? [configured]
      : (await tx.many<{ email: string }>(`select email::text as email from profiles where platform_role = 'super_admin' and email is not null and status = 'active'`)).map((r) => r.email);
    for (const email of new Set(recipients)) await this.enqueue(template, { email }, { platformUrl: this.config.platformUrl, ...payload }, tx, null);
  }

  private async brand(storeId: string | null): Promise<EmailBrand> {
    const platform = await this.platform.get<{ name?: string; logoUrl?: string; primaryColor?: string; accentColor?: string; supportEmail?: string }>('platform');
    const platformName = platform.name || 'StoreKholo';
    if (!storeId) {
      return { name: platformName, siteUrl: this.config.platformUrl, logoUrl: platform.logoUrl, primaryColor: platform.primaryColor, accentColor: platform.accentColor, supportEmail: platform.supportEmail };
    }
    const row = await this.db.one<{ slug: string; custom_domain: string | null; domain_status: string }>(
      `select slug::text as slug, custom_domain::text as custom_domain, domain_status from stores where id = $1`,
      [storeId],
    );
    const info = (await this.settings.store(storeId)) as Record<string, any>;
    return {
      name: info.name,
      siteUrl: this.config.storeUrl(row),
      logoUrl: info.logoUrl,
      primaryColor: info.primaryColor || platform.primaryColor,
      accentColor: info.primaryColor ? info.primaryColor : platform.accentColor,
      supportEmail: info.supportEmail || info.email,
      poweredBy: platformName,
    };
  }

  async render(templateKey: string, payload: Record<string, unknown>, storeId: string | null = null, draft?: { subject?: string; html?: string }) {
    const template = await this.db.maybeOne<{ subject: string; html: string; is_active: boolean }>(
      'select subject, html, is_active from email_templates where key = $1',
      [templateKey],
    );
    if (!template) throw new EmailDeliveryError(`Unknown email template ${templateKey}`, false);
    const brand = await this.brand(storeId);
    if (!storeId && !templateKey.startsWith('platform_') && typeof payload.storeName === 'string') {
      brand.poweredBy = brand.name;
      brand.name = payload.storeName;
    }
    const data = { storeName: brand.name, siteUrl: brand.siteUrl, platformName: brand.poweredBy ?? brand.name, ...payload };
    const subject = renderTemplate(draft?.subject ?? template.subject, data).replace(/&amp;/g, '&').replace(/&#39;/g, "'");
    const html = emailLayout({ brand, preheader: subject, body: renderTemplate(draft?.html ?? template.html, data) });
    return { subject, html, active: template.is_active, fromName: brand.name };
  }

  async status() {
    const counts = await this.db.one<{ queued: number; failed: number; dead: number; sent_today: number; last_error: string | null; last_sent: string | null }>(
      `select
         count(*) filter (where status = 'queued')::int as queued,
         count(*) filter (where status = 'failed' and attempts < $1)::int as failed,
         count(*) filter (where status = 'failed' and attempts >= $1)::int as dead,
         count(*) filter (where status = 'sent' and sent_at > now() - interval '24 hours' and provider_message_id is distinct from 'log-only')::int as sent_today,
         (select last_error from email_outbox where status = 'failed' order by created_at desc limit 1) as last_error,
         max(sent_at) as last_sent
       from email_outbox`,
      [MAX_ATTEMPTS],
    );
    const env = this.config.env;
    const problems: string[] = [];
    if (!env.EMAIL_WORKER_ENABLED) problems.push('EMAIL_WORKER_ENABLED is false, so queued emails are never sent. Set it to true in the backend .env and restart.');
    if (env.BREVO_API_KEY?.startsWith('xsmtpsib-')) problems.push('BREVO_API_KEY is an SMTP key (it starts with xsmtpsib-). Create an API key in Brevo under SMTP & API → API Keys; it starts with xkeysib-.');
    if (counts.last_error && counts.failed + counts.dead > 0) problems.push(`Last delivery error: ${explainBrevoError(counts.last_error)} (${counts.last_error.slice(0, 200)})`);
    if (!this.brevo.enabled) problems.push('BREVO_API_KEY is empty, so emails are only written to the server log. Add your Brevo API key (it starts with xkeysib-) to the backend .env and restart.');
    if (counts.dead > 0) problems.push(`${counts.dead} email(s) failed ${MAX_ATTEMPTS} times and stopped retrying. The most common cause is a sender address that is not verified in Brevo.`);
    return {
      workerEnabled: env.EMAIL_WORKER_ENABLED,
      provider: this.brevo.enabled ? 'brevo' : 'log-only',
      senderEmail: env.BREVO_SENDER_EMAIL,
      senderName: env.BREVO_SENDER_NAME,
      dailyLimit: env.BREVO_DAILY_LIMIT,
      platformRecipients: env.ADMIN_NOTIFICATION_EMAIL ? [env.ADMIN_NOTIFICATION_EMAIL] : 'super admins',
      ...counts,
      problems,
    };
  }

  async outbox(query: { page?: number; pageSize?: number; q?: string; sort?: string; direction?: string; status?: string; template?: string; storeId?: string }, storeId: string | null) {
    const { limit, offset } = pageWindow({ page: query.page ?? 1, pageSize: query.pageSize ?? 25 });
    const params: unknown[] = [];
    const where: string[] = [];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.split('?').join(`$${params.length}`));
    };
    if (storeId) add('o.store_id = ?', storeId);
    else if (query.storeId) add('o.store_id = ?', query.storeId);
    if (query.status === 'dead') where.push(`o.status = 'failed' and o.attempts >= ${MAX_ATTEMPTS}`);
    else if (query.status) add('o.status::text = ?', query.status);
    if (query.template) add('o.template_key = ?', query.template);
    if (query.q) add(`(o.to_email::text ilike ? or o.template_key ilike ? or coalesce(s.name, '') ilike ?)`, `%${query.q}%`);
    params.push(limit, offset);
    const rows = await this.db.many(
      `select o.id, o.to_email, o.to_name, o.template_key, t.name as template_name, o.status, o.attempts, o.last_error, o.provider_message_id,
              o.send_after, o.sent_at, o.created_at, o.store_id, s.name as store_name, o.attempts >= ${MAX_ATTEMPTS} as gave_up, count(*) over() as total_count
       from email_outbox o left join stores s on s.id = o.store_id left join email_templates t on t.key = o.template_key
       ${where.length ? `where ${where.join(' and ')}` : ''}
       order by ${orderBy(query.sort, query.direction, { created: 'o.created_at', sent: 'o.sent_at', to: 'o.to_email', template: 'o.template_key', status: 'o.status' }, 'o.created_at desc')}
       limit $${params.length - 1} offset $${params.length}`,
      params,
    );
    return toPage(rows, { page: query.page ?? 1, pageSize: limit });
  }

  async retry(id: string, storeId: string | null) {
    await this.db.one(
      `update email_outbox set status = 'queued', attempts = 0, last_error = null, send_after = now()
       where id = $1 and status = 'failed'${storeId ? ' and store_id = $2' : ''} returning id`,
      storeId ? [id, storeId] : [id],
      'Email',
    );
    this.kick();
  }

  async sendTest(to: string, storeId: string | null, templateKey = 'order_confirmation', payload: Record<string, unknown> = {}, draft?: { subject?: string; html?: string }) {
    const { subject, html, fromName } = await this.render(templateKey, payload, storeId, draft);
    try {
      const messageId = await this.brevo.send({ to: { email: to }, subject: `[Test] ${subject}`, html, fromName });
      return { sent: true, messageId, delivery: this.brevo.enabled ? 'brevo' : 'log-only' };
    } catch (error) {
      const message = (error as Error).message;
      this.logger.warn(`Test email failed: ${message}`);
      throw new BadRequestException(`${explainBrevoError(message)} (${message})`);
    }
  }

  async processOutbox() {
    if (this.running) return 0;
    this.running = true;
    try {
      const remaining = await this.remainingDailyQuota();
      if (remaining <= 0) return 0;
      const batch = await this.db.many<OutboxRow>(
        `update email_outbox set status = 'sending', attempts = attempts + 1
         where id in (
           select id from email_outbox
           where status in ('queued', 'failed') and send_after <= now() and attempts < $1
           order by send_after limit $2 for update skip locked
         ) returning id, store_id, to_email, to_name, template_key, payload, attempts`,
        [MAX_ATTEMPTS, Math.min(BATCH_SIZE, remaining)],
      );
      for (const row of batch) await this.deliver(row);
      return batch.length;
    } catch (error) {
      this.logger.error(`Outbox processing failed: ${(error as Error).message}`);
      return 0;
    } finally {
      this.running = false;
    }
  }

  private async deliver(row: OutboxRow) {
    try {
      const { subject, html, active, fromName } = await this.render(row.template_key, row.payload, row.store_id);
      if (!active) {
        await this.db.exec(`update email_outbox set status = 'sent', sent_at = now(), last_error = 'template inactive' where id = $1`, [row.id]);
        return;
      }
      const messageId = await this.brevo.send({ to: { email: row.to_email, name: row.to_name }, subject, html, tags: [row.template_key], fromName });
      await this.db.exec(`update email_outbox set status = 'sent', sent_at = now(), provider_message_id = $2, last_error = null where id = $1`, [row.id, messageId]);
    } catch (error) {
      const retryable = !(error instanceof EmailDeliveryError) || error.retryable;
      const attempts = retryable ? row.attempts : MAX_ATTEMPTS;
      const delayMinutes = Math.min(2 ** row.attempts, 120);
      await this.db.exec(
        `update email_outbox set status = 'failed', attempts = $2, last_error = $3, send_after = now() + ($4 || ' minutes')::interval where id = $1`,
        [row.id, attempts, (error as Error).message.slice(0, 500), String(delayMinutes)],
      );
      this.logger.warn(`Email ${row.id} (${row.template_key}) failed attempt ${row.attempts}: ${(error as Error).message}`);
    }
  }

  private async remainingDailyQuota() {
    if (!this.brevo.enabled) return BATCH_SIZE;
    const { count } = await this.db.one<{ count: number }>(
      `select count(*)::int as count from email_outbox where status = 'sent' and sent_at > now() - interval '24 hours' and provider_message_id <> 'log-only'`,
    );
    return this.config.env.BREVO_DAILY_LIMIT - count;
  }
}
