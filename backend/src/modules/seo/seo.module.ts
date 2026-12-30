import { Controller, Get, Header, Module } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
import { escapeXml } from '../../common/utils/text';
import { AppConfig } from '../../config/app-config';
import { CurrentStore, StoreContext } from '../../common/store/store-context';

const STATIC_PATHS = ['/', '/shop', '/about', '/contact', '/faq', '/track', '/policies/privacy', '/policies/terms', '/policies/returns', '/policies/shipping'];

@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller()
export class SeoController {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfig,
  ) {}

  @Get('sitemap.xml')
  @Header('Content-Type', 'application/xml; charset=utf-8')
  @Header('Cache-Control', 'private, max-age=600')
  async sitemap(@CurrentStore() store: StoreContext) {
    const row = await this.db.one<{ slug: string; custom_domain: string | null; domain_status: string }>(`select slug::text as slug, custom_domain::text as custom_domain, domain_status from stores where id = $1`, [store.id]);
    const site = this.config.storeUrl(row);
    const [products, categories, collections] = await Promise.all([
      this.db.many(`select slug, updated_at from products where status = 'active' and store_id = $1 order by updated_at desc limit 45000`, [store.id]),
      this.db.many(`select slug, updated_at from categories where is_active and store_id = $1`, [store.id]),
      this.db.many(`select slug, updated_at from collections where is_active and store_id = $1`, [store.id]),
    ]);
    const entry = (path: string, lastmod?: Date, priority = '0.6') =>
      `<url><loc>${escapeXml(site + path)}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ''}<priority>${priority}</priority></url>`;
    const urls = [
      ...STATIC_PATHS.map((p) => entry(p, undefined, p === '/' ? '1.0' : '0.5')),
      ...categories.map((c) => entry(`/category/${c.slug}`, c.updated_at, '0.7')),
      ...collections.map((c) => entry(`/collection/${c.slug}`, c.updated_at, '0.7')),
      ...products.map((p) => entry(`/products/${p.slug}`, p.updated_at, '0.8')),
    ];
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`;
  }

  @Get('health')
  @Header('Cache-Control', 'no-store')
  async health() {
    const started = Date.now();
    await this.db.one('select 1 as ok');
    const latencyMs = Date.now() - started;
    const queues = await this.db.one<{ emails_waiting: number; oldest_email_minutes: number | null; webhooks_waiting: number }>(
      `select (select count(*)::int from email_outbox where status = 'queued' and send_after <= now()) as emails_waiting,
         (select floor(extract(epoch from now() - min(send_after)) / 60)::int from email_outbox where status = 'queued' and send_after <= now()) as oldest_email_minutes,
         (select count(*)::int from webhook_deliveries where status = 'pending' and next_attempt_at <= now()) as webhooks_waiting`,
    );
    const stalled = (queues.oldest_email_minutes ?? 0) > 60;
    return { status: stalled ? 'degraded' : 'ok', database: 'ok', latencyMs, queues, time: new Date().toISOString() };
  }
}

@Module({ controllers: [SeoController] })
export class SeoModule {}
