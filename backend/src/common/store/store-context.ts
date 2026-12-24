import { createParamDecorator, ExecutionContext, Injectable, NotFoundException, SetMetadata } from '@nestjs/common';
import { Request } from 'express';
import { AppConfig } from '../../config/app-config';
import { DatabaseService } from '../database/database.service';

export interface StoreContext {
  id: string;
  slug: string;
  name: string;
  status: 'pending_payment' | 'pending_review' | 'active' | 'suspended' | 'cancelled';
  currency: string;
  ownerId: string | null;
  planId: string | null;
  currentPeriodEnd: string | null;
  customDomain: string | null;
  domainStatus: string;
}

export const STORE_HEADER = 'x-store-slug';
export const STORE_HOST_HEADER = 'x-store-host';
export const OPEN_STORE_KEY = 'requiresOpenStore';
const RESERVED = new Set(['www', 'api', 'app', 'admin', 'platform', 'stores', 'mail', 'dashboard']);
const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

export const RequiresOpenStore = () => SetMetadata(OPEN_STORE_KEY, true);

export const CurrentStore = createParamDecorator((_: unknown, ctx: ExecutionContext): StoreContext => {
  const store = ctx.switchToHttp().getRequest<Request & { store?: StoreContext }>().store;
  if (!store) throw new NotFoundException('Store not found. Open the store from its own address or dashboard.');
  return store;
});

export const OptionalStore = createParamDecorator((_: unknown, ctx: ExecutionContext): StoreContext | undefined => {
  return ctx.switchToHttp().getRequest<Request & { store?: StoreContext }>().store;
});

@Injectable()
export class StoreResolver {
  private readonly cache = new Map<string, { store: StoreContext | null; expires: number }>();

  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfig,
  ) {}

  static isReservedSlug(slug: string) {
    return RESERVED.has(slug) || !SLUG.test(slug);
  }

  async fromRequest(req: Request): Promise<StoreContext | null> {
    const slug = req.header(STORE_HEADER)?.trim().toLowerCase();
    if (slug) return SLUG.test(slug) ? this.lookup('slug', slug) : null;
    const host = req.header(STORE_HOST_HEADER)?.trim().toLowerCase().replace(/:\d+$/, '');
    if (!host) return null;
    const root = this.config.env.PLATFORM_ROOT_DOMAIN.toLowerCase();
    if (host === root || host === `www.${root}`) return null;
    if (host.endsWith(`.${root}`)) {
      const label = host.slice(0, -(root.length + 1));
      if (label.includes('.') || RESERVED.has(label)) return null;
      return this.lookup('slug', label);
    }
    return this.lookup('domain', host.replace(/^www\./, ''));
  }

  invalidate() {
    this.cache.clear();
  }

  private async lookup(kind: 'slug' | 'domain', value: string) {
    const key = `${kind}:${value}`;
    const hit = this.cache.get(key);
    if (hit && hit.expires > Date.now()) return hit.store;
    const where = kind === 'slug' ? 'slug = $1' : `custom_domain = $1 and domain_status in ('verified', 'active')`;
    const store = await this.db.maybeOne<StoreContext>(
      `select id, slug::text, name, status, currency, owner_id as "ownerId", plan_id as "planId", current_period_end as "currentPeriodEnd",
         custom_domain::text as "customDomain", domain_status as "domainStatus"
       from stores where ${where}`,
      [value],
    );
    if (this.cache.size > 2000) this.cache.clear();
    this.cache.set(key, { store, expires: Date.now() + 30_000 });
    return store;
  }
}
