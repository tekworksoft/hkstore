import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DatabaseService, Tx } from '../../common/database/database.service';
import { renderTemplate } from '../../common/utils/text';
import { AppConfig } from '../../config/app-config';
import { PlatformSettingsService, SettingsService } from '../content/settings.service';
import { BrevoClient, EmailDeliveryError } from './brevo.client';
import { emailLayout } from './email-layout';

const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 20;
const POLL_MS = 15_000;

export type TemplateKey =
  | 'welcome' | 'order_confirmation' | 'payment_confirmation' | 'payment_failed' | 'order_status' | 'order_shipped'
  | 'refund_issued' | 'support_received' | 'support_reply' | 'admin_new_order' | 'admin_support' | 'low_stock'
  | 'platform_payment_submitted' | 'platform_payment_approved' | 'platform_payment_rejected' | 'platform_store_suspended' | 'platform_store_expiring';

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

  onModuleInit() {
    if (this.config.env.EMAIL_WORKER_ENABLED && this.config.env.NODE_ENV !== 'test') {
      this.timer = setInterval(() => void this.processOutbox(), POLL_MS);
      this.timer.unref();
    }
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async enqueue(template: TemplateKey, to: { email: string; name?: string | null }, payload: Record<string, unknown> = {}, tx: Tx = this.db, storeId: string | null = null) {
    await tx.exec(`insert into email_outbox (store_id, to_email, to_name, template_key, payload) values ($1, $2, $3, $4, $5)`, [
      storeId, to.email, to.name ?? null, template, JSON.stringify(payload),
    ]);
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
    const email = this.config.env.ADMIN_NOTIFICATION_EMAIL;
    if (email) await this.enqueue(template, { email }, payload, tx, null);
  }

  private async brand(storeId: string | null) {
    if (!storeId) {
      const platform = await this.platform.get<{ name?: string }>('platform');
      return { name: platform.name ?? 'StoreKholo', url: this.config.platformUrl };
    }
    const row = await this.db.one<{ slug: string; custom_domain: string | null; domain_status: string }>(
      `select slug::text as slug, custom_domain::text as custom_domain, domain_status from stores where id = $1`,
      [storeId],
    );
    const info = await this.settings.store(storeId);
    return { name: info.name, url: this.config.storeUrl(row) };
  }

  async render(templateKey: string, payload: Record<string, unknown>, storeId: string | null = null) {
    const template = await this.db.maybeOne<{ subject: string; html: string; is_active: boolean }>(
      'select subject, html, is_active from email_templates where key = $1',
      [templateKey],
    );
    if (!template) throw new EmailDeliveryError(`Unknown email template ${templateKey}`, false);
    const brand = await this.brand(storeId);
    const data = { storeName: brand.name, siteUrl: brand.url, ...payload };
    const subject = renderTemplate(template.subject, data).replace(/&amp;/g, '&').replace(/&#39;/g, "'");
    const html = emailLayout({
      storeName: brand.name,
      siteUrl: brand.url,
      preheader: subject,
      body: renderTemplate(template.html, data),
      footer: `${brand.name} · ${brand.url.replace(/^https?:\/\//, '')} · You are receiving this email because of activity on your account or order.`,
    });
    return { subject, html, active: template.is_active, fromName: brand.name };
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
