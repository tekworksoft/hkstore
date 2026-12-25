import { Injectable } from '@nestjs/common';
import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const boolOn = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === undefined || v === 'true' || v === '1');

const list = z
  .string()
  .optional()
  .transform((v) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean));

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  SITE_URL: z.string().url(),
  PLATFORM_ROOT_DOMAIN: z.string().min(1).default('localhost'),
  STORE_URL_TEMPLATE: z.string().optional(),
  PLATFORM_CNAME_TARGET: z.string().optional(),
  CLOUDFLARE_API_TOKEN: z.string().optional(),
  CLOUDFLARE_ZONE_ID: z.string().optional(),
  STORE_GRACE_DAYS: z.coerce.number().int().min(0).default(3),
  API_URL: z.string().url(),
  ADMIN_URL: z.string().url().optional(),
  CORS_ORIGINS: list,
  TRUST_PROXY: bool,
  DATABASE_URL: z.string().min(1),
  DATABASE_SSL: bool,
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_JWT_SECRET: z.string().optional(),
  STORE_CURRENCY: z.string().length(3).default('USD'),
  BREVO_API_KEY: z.string().optional(),
  BREVO_SENDER_EMAIL: z.string().email().default('orders@mail.storekholo.pk'),
  BREVO_SENDER_NAME: z.string().default('StoreKholo'),
  BREVO_DAILY_LIMIT: z.coerce.number().int().positive().default(300),
  ADMIN_NOTIFICATION_EMAIL: z.string().email().optional(),
  PAYMENT_PROVIDERS: list,
  PAYMENT_MANUAL_LABEL: z.string().default('Cash on delivery'),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  ENABLE_API_DOCS: bool,
  EMAIL_WORKER_ENABLED: boolOn,
  SERVERLESS: bool,
});

export type Env = z.infer<typeof envSchema>;

@Injectable()
export class AppConfig {
  readonly env: Env;

  constructor() {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new Error(`Invalid environment configuration: ${issues}`);
    }
    this.env = parsed.data;
    if (this.isProduction) this.assertProductionSafety();
  }

  get isProduction() {
    return this.env.NODE_ENV === 'production';
  }

  get platformUrl() {
    return this.env.SITE_URL.replace(/\/$/, '');
  }

  get adminUrl() {
    return this.env.ADMIN_URL ?? `${this.platformUrl}/platform`;
  }

  dashboardUrl(slug: string) {
    return `${this.platformUrl}/dashboard/${slug}`;
  }

  storeUrl(store: { slug: string; custom_domain?: string | null; domain_status?: string | null }) {
    if (store.custom_domain && store.domain_status === 'active') return `https://${store.custom_domain}`;
    const template = this.env.STORE_URL_TEMPLATE ?? (this.env.PLATFORM_ROOT_DOMAIN === 'localhost' ? 'http://{slug}.localhost:5173' : `https://{slug}.${this.env.PLATFORM_ROOT_DOMAIN}`);
    return template.replace('{slug}', store.slug);
  }

  get cnameTarget() {
    return this.env.PLATFORM_CNAME_TARGET ?? `stores.${this.env.PLATFORM_ROOT_DOMAIN}`;
  }

  get paymentProviders() {
    return this.env.PAYMENT_PROVIDERS.length ? this.env.PAYMENT_PROVIDERS : ['manual'];
  }

  private assertProductionSafety() {
    const missing = (['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] as const).filter((k) => !this.env[k]);
    if (missing.length) throw new Error(`Missing production configuration: ${missing.join(', ')}`);
    if (this.paymentProviders.includes('stripe') && (!this.env.STRIPE_SECRET_KEY || !this.env.STRIPE_WEBHOOK_SECRET)) {
      throw new Error('Stripe is enabled but STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET is missing');
    }
  }
}
