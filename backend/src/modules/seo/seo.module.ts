import { Controller, Get, Header, Module } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
import { escapeXml } from '../../common/utils/text';
import { AppConfig } from '../../config/app-config';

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
  @Header('Cache-Control', 'public, max-age=3600, s-maxage=3600')
  async sitemap() {
    const site = this.config.env.SITE_URL.replace(/\/$/, '');
    const [products, categories, collections] = await Promise.all([
      this.db.many(`select slug, updated_at from products where status = 'active' order by updated_at desc limit 45000`),
      this.db.many(`select slug, updated_at from categories where is_active`),
      this.db.many(`select slug, updated_at from collections where is_active`),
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
    return { status: 'ok', database: 'ok', latencyMs: Date.now() - started, time: new Date().toISOString() };
  }
}

@Module({ controllers: [SeoController] })
export class SeoModule {}
