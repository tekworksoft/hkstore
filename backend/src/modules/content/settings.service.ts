import { Injectable } from '@nestjs/common';
import { DatabaseService, Tx } from '../../common/database/database.service';

export interface StoreInfo {
  name: string;
  tagline: string;
  email: string;
  supportEmail: string;
  currency: string;
  locale: string;
  country: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  [key: string]: unknown;
}

type Entry = { value: any; isPublic: boolean };

@Injectable()
export class SettingsService {
  private readonly cache = new Map<string, { at: number; values: Map<string, Entry> }>();

  constructor(private readonly db: DatabaseService) {}

  private async load(storeId: string) {
    const hit = this.cache.get(storeId);
    if (hit && Date.now() - hit.at < 60_000) return hit.values;
    const rows = await this.db.many<{ key: string; value: unknown; is_public: boolean }>('select key, value, is_public from store_settings where store_id = $1', [storeId]);
    const values = new Map(rows.map((r) => [r.key, { value: r.value, isPublic: r.is_public }]));
    if (this.cache.size > 1000) this.cache.clear();
    this.cache.set(storeId, { at: Date.now(), values });
    return values;
  }

  async get<T = Record<string, unknown>>(storeId: string, key: string, fallback: T = {} as T): Promise<T> {
    return ((await this.load(storeId)).get(key)?.value as T) ?? fallback;
  }

  async publicSettings(storeId: string) {
    const values = await this.load(storeId);
    return Object.fromEntries([...values].filter(([, v]) => v.isPublic).map(([k, v]) => [k, v.value]));
  }

  async all(storeId: string) {
    const values = await this.load(storeId);
    return Object.fromEntries([...values].map(([k, v]) => [k, { value: v.value, isPublic: v.isPublic }]));
  }

  async store(storeId: string): Promise<StoreInfo> {
    return this.get<StoreInfo>(storeId, 'store', { name: 'Store', tagline: '', email: '', supportEmail: '', currency: 'USD', locale: 'en-US', country: 'US' });
  }

  async set(storeId: string, key: string, value: unknown, isPublic?: boolean, tx: Tx = this.db) {
    const row = await tx.one(
      `insert into store_settings (store_id, key, value, is_public) values ($1, $2, $3, coalesce($4, true))
       on conflict (store_id, key) do update set value = excluded.value, is_public = coalesce($4, store_settings.is_public), updated_at = now()
       returning key, value, is_public`,
      [storeId, key, JSON.stringify(value), isPublic ?? null],
    );
    this.cache.delete(storeId);
    return row;
  }
}

@Injectable()
export class PlatformSettingsService {
  private cache: { at: number; values: Map<string, any> } | null = null;

  constructor(private readonly db: DatabaseService) {}

  async get<T = Record<string, any>>(key: string, fallback: T = {} as T): Promise<T> {
    if (!this.cache || Date.now() - this.cache.at > 60_000) {
      const rows = await this.db.many<{ key: string; value: unknown }>('select key, value from platform_settings');
      this.cache = { at: Date.now(), values: new Map(rows.map((r) => [r.key, r.value])) };
    }
    return (this.cache.values.get(key) as T) ?? fallback;
  }

  async set(key: string, value: unknown) {
    const row = await this.db.one(
      `insert into platform_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value, updated_at = now() returning key, value`,
      [key, JSON.stringify(value)],
    );
    this.cache = null;
    return row;
  }
}
