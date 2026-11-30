import { Injectable } from '@nestjs/common';
import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const list = z
  .string()
  .optional()
  .transform((v) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean));

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  SITE_URL: z.string().url(),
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
  BREVO_SENDER_EMAIL: z.string().email().default('orders@mail.hkstore.men'),
  BREVO_SENDER_NAME: z.string().default('Halkon'),
  BREVO_DAILY_LIMIT: z.coerce.number().int().positive().default(300),
  ADMIN_NOTIFICATION_EMAIL: z.string().email().optional(),
  PAYMENT_PROVIDERS: list,
  PAYMENT_MANUAL_LABEL: z.string().default('Cash on delivery'),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  ENABLE_API_DOCS: bool,
  EMAIL_WORKER_ENABLED: bool,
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

  get adminUrl() {
    return this.env.ADMIN_URL ?? `${this.env.SITE_URL}/admin`;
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
