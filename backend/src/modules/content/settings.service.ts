import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';

export interface StoreInfo {
  name: string;
  tagline: string;
  email: string;
  supportEmail: string;
  currency: string;
  locale: string;
  country: string;
  [key: string]: unknown;
}

@Injectable()
export class SettingsService {
  private cache: { at: number; values: Map<string, { value: any; isPublic: boolean }> } | null = null;

  constructor(private readonly db: DatabaseService) {}

  private async load() {
    if (this.cache && Date.now() - this.cache.at < 60_000) return this.cache.values;
    const rows = await this.db.many<{ key: string; value: unknown; is_public: boolean }>('select key, value, is_public from store_settings');
    this.cache = { at: Date.now(), values: new Map(rows.map((r) => [r.key, { value: r.value, isPublic: r.is_public }])) };
    return this.cache.values;
  }

  async get<T = Record<string, unknown>>(key: string, fallback: T = {} as T): Promise<T> {
    return ((await this.load()).get(key)?.value as T) ?? fallback;
  }

  async publicSettings() {
    const values = await this.load();
    return Object.fromEntries([...values].filter(([, v]) => v.isPublic).map(([k, v]) => [k, v.value]));
  }

  async all() {
    const values = await this.load();
    return Object.fromEntries([...values].map(([k, v]) => [k, { value: v.value, isPublic: v.isPublic }]));
  }

  async store(): Promise<StoreInfo> {
    return this.get<StoreInfo>('store', { name: 'Halkon', tagline: '', email: '', supportEmail: '', currency: 'USD', locale: 'en-US', country: 'US' });
  }

  async set(key: string, value: unknown, isPublic?: boolean) {
    const row = await this.db.one(
      `insert into store_settings (key, value, is_public) values ($1, $2, coalesce($3, true))
       on conflict (key) do update set value = excluded.value, is_public = coalesce($3, store_settings.is_public), updated_at = now()
       returning key, value, is_public`,
      [key, JSON.stringify(value), isPublic ?? null],
    );
    this.cache = null;
    return row;
  }
}
