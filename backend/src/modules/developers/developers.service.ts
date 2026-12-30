import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { createHash, createHmac, randomBytes } from 'crypto';
import { lookup } from 'dns/promises';
import { isIP } from 'net';
import { AuditService } from '../../common/audit/audit.service';
import { DatabaseService, Tx } from '../../common/database/database.service';
import { AppConfig } from '../../config/app-config';

export const API_SCOPES = ['read_products', 'write_inventory', 'read_orders', 'write_orders'] as const;
export type ApiScope = (typeof API_SCOPES)[number];
export const WEBHOOK_EVENTS = ['order.created', 'order.paid', 'order.shipped', 'order.cancelled'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

const MAX_ATTEMPTS = 6;
const BACKOFF_MINUTES = [1, 5, 30, 120, 360, 720];
const MAX_ENDPOINTS = 10;
const MAX_KEYS = 20;

export interface ApiKeyContext {
  keyId: string;
  storeId: string;
  scopes: string[];
}

const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === '::1' || v === '::' || v.startsWith('fe80') || v.startsWith('fc') || v.startsWith('fd')) return true;
    const mapped = /::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    return mapped ? isPrivateAddress(mapped[1]!) : false;
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168) || (a === 100 && b! >= 64 && b! <= 127) || a! >= 224;
}

export function signPayload(secret: string, timestamp: string, body: string) {
  return createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

@Injectable()
export class DevelopersService {
  private readonly logger = new Logger(DevelopersService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly config: AppConfig,
  ) {}

  private get allowPrivate() {
    return this.config.env.NODE_ENV === 'test';
  }

  listKeys(storeId: string) {
    return this.db.many(
      `select id, name, prefix, scopes, created_at, last_used_at from api_keys where store_id = $1 and revoked_at is null order by created_at desc`,
      [storeId],
    );
  }

  async createKey(storeId: string, actorId: string, name: string, scopes: string[]) {
    const clean = [...new Set(scopes)].filter((s): s is ApiScope => (API_SCOPES as readonly string[]).includes(s));
    if (!clean.length) throw new BadRequestException('Choose at least one permission for this key.');
    const { count } = await this.db.one<{ count: number }>(`select count(*)::int as count from api_keys where store_id = $1 and revoked_at is null`, [storeId]);
    if (count >= MAX_KEYS) throw new BadRequestException(`A store can have up to ${MAX_KEYS} active keys. Revoke one you no longer use.`);
    const key = `skh_live_${randomBytes(24).toString('base64url')}`;
    const row = await this.db.one(
      `insert into api_keys (store_id, name, prefix, key_hash, scopes, created_by) values ($1, $2, $3, $4, $5, $6)
       returning id, name, prefix, scopes, created_at, last_used_at`,
      [storeId, name.trim(), key.slice(0, 13), hashKey(key), clean, actorId],
    );
    await this.audit.log({ storeId, actorId, action: 'create', entity: 'ApiKey', entityId: row.id, data: { scopes: clean } });
    return { ...row, key };
  }

  async revokeKey(storeId: string, actorId: string, id: string) {
    const row = await this.db.maybeOne(`update api_keys set revoked_at = now() where id = $1 and store_id = $2 and revoked_at is null returning id`, [id, storeId]);
    if (!row) throw new NotFoundException('Key not found');
    await this.audit.log({ storeId, actorId, action: 'revoke', entity: 'ApiKey', entityId: id });
  }

  async authenticate(header: string | undefined, scope: ApiScope): Promise<ApiKeyContext> {
    if (!header || !/^skh_live_[A-Za-z0-9_-]{20,}$/.test(header)) throw new UnauthorizedException('Send your API key in the X-Api-Key header.');
    const row = await this.db.maybeOne<{ id: string; store_id: string; scopes: string[]; last_used_at: string | null }>(
      `select k.id, k.store_id, k.scopes, k.last_used_at from api_keys k join stores s on s.id = k.store_id
       where k.key_hash = $1 and k.revoked_at is null and s.status <> 'cancelled'`,
      [hashKey(header)],
    );
    if (!row) throw new UnauthorizedException('This API key is not valid or was revoked.');
    if (!row.scopes.includes(scope)) throw new ForbiddenException(`This key does not have the ${scope} permission.`);
    if (!row.last_used_at || Date.now() - new Date(row.last_used_at).getTime() > 60_000) {
      await this.db.exec(`update api_keys set last_used_at = now() where id = $1`, [row.id]);
    }
    return { keyId: row.id, storeId: row.store_id, scopes: row.scopes };
  }

  listEndpoints(storeId: string) {
    return this.db.many(
      `select e.id, e.url, e.events, e.is_active, e.created_at, concat(left(e.secret, 10), '…') as secret_hint,
         (select count(*)::int from webhook_deliveries d where d.endpoint_id = e.id and d.status = 'failed') as failed_count,
         (select max(delivered_at) from webhook_deliveries d where d.endpoint_id = e.id) as last_delivered_at
       from webhook_endpoints e where e.store_id = $1 order by e.created_at desc`,
      [storeId],
    );
  }

  async assertSafeUrl(raw: string) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      throw new BadRequestException('Enter a full web address, starting with https://');
    }
    if (url.username || url.password) throw new BadRequestException('Do not put a username or password in the address.');
    if (url.protocol !== 'https:' && !(this.allowPrivate && url.protocol === 'http:')) throw new BadRequestException('Webhook addresses must start with https://');
    if (this.allowPrivate) return url;
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new BadRequestException('That address is not reachable from the internet.');
    const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
    if (!addresses.length) throw new BadRequestException('We could not find that web address. Check it and try again.');
    if (addresses.some((a) => isPrivateAddress(a.address))) throw new BadRequestException('That address points to a private network, which is not allowed.');
    return url;
  }

  async createEndpoint(storeId: string, actorId: string, rawUrl: string, events: string[]) {
    const clean = [...new Set(events)].filter((e): e is WebhookEvent => (WEBHOOK_EVENTS as readonly string[]).includes(e));
    if (!clean.length) throw new BadRequestException('Choose at least one event.');
    const url = await this.assertSafeUrl(rawUrl);
    const { count } = await this.db.one<{ count: number }>(`select count(*)::int as count from webhook_endpoints where store_id = $1`, [storeId]);
    if (count >= MAX_ENDPOINTS) throw new BadRequestException(`A store can have up to ${MAX_ENDPOINTS} webhook addresses.`);
    const secret = `whsec_${randomBytes(24).toString('base64url')}`;
    const row = await this.db.one(
      `insert into webhook_endpoints (store_id, url, events, secret, created_by) values ($1, $2, $3, $4, $5) returning id, url, events, is_active, created_at`,
      [storeId, url.toString(), clean, secret, actorId],
    );
    await this.audit.log({ storeId, actorId, action: 'create', entity: 'WebhookEndpoint', entityId: row.id, data: { url: url.origin, events: clean } });
    return { ...row, secret };
  }

  async updateEndpoint(storeId: string, actorId: string, id: string, patch: { isActive?: boolean; events?: string[] }) {
    const events = patch.events ? [...new Set(patch.events)].filter((e) => (WEBHOOK_EVENTS as readonly string[]).includes(e)) : null;
    if (events && !events.length) throw new BadRequestException('Choose at least one event.');
    const row = await this.db.maybeOne(
      `update webhook_endpoints set is_active = coalesce($3, is_active), events = coalesce($4, events) where id = $1 and store_id = $2 returning id, url, events, is_active, created_at`,
      [id, storeId, patch.isActive ?? null, events],
    );
    if (!row) throw new NotFoundException('Webhook not found');
    await this.audit.log({ storeId, actorId, action: 'update', entity: 'WebhookEndpoint', entityId: id });
    return row;
  }

  async deleteEndpoint(storeId: string, actorId: string, id: string) {
    const row = await this.db.maybeOne(`delete from webhook_endpoints where id = $1 and store_id = $2 returning id`, [id, storeId]);
    if (!row) throw new NotFoundException('Webhook not found');
    await this.audit.log({ storeId, actorId, action: 'delete', entity: 'WebhookEndpoint', entityId: id });
  }

  deliveries(storeId: string, endpointId: string) {
    return this.db.many(
      `select id, event, status, attempts, last_status, last_error, created_at, delivered_at, next_attempt_at
       from webhook_deliveries where store_id = $1 and endpoint_id = $2 order by created_at desc limit 50`,
      [storeId, endpointId],
    );
  }

  async sendTest(storeId: string, endpointId: string) {
    const endpoint = await this.db.one(`select id from webhook_endpoints where id = $1 and store_id = $2`, [endpointId, storeId], 'Webhook');
    const store = await this.db.one(`select id, slug::text as slug from stores where id = $1`, [storeId]);
    const delivery = await this.db.one<{ id: string }>(
      `insert into webhook_deliveries (endpoint_id, store_id, event, payload) values ($1, $2, 'ping', $3) returning id`,
      [endpoint.id, storeId, JSON.stringify({ event: 'ping', created_at: new Date().toISOString(), store: { id: store.id, slug: store.slug }, data: { message: 'Your webhook is connected.' } })],
    );
    await this.deliver(Number(delivery.id));
    return this.db.one(`select id, event, status, attempts, last_status, last_error, created_at, delivered_at from webhook_deliveries where id = $1`, [delivery.id]);
  }

  async orderPayload(q: Tx | DatabaseService, orderId: string) {
    const order = await q.one(
      `select o.id, o.number, o.status, o.payment_status, o.fulfillment_status, o.email, o.currency, o.subtotal, o.discount_total, o.shipping_total, o.tax_total, o.total,
         o.discount_code, o.shipping_method_name, o.shipping_address, o.payment_provider, o.payment_method, o.carrier, o.tracking_number, o.tracking_url,
         o.placed_at, o.paid_at, o.shipped_at, o.cancelled_at, o.store_id
       from orders o where o.id = $1`,
      [orderId],
      'Order',
    );
    const items = await q.many(
      `select product_id, variant_id, title, variant_title, sku, quantity, unit_price, total from order_items where order_id = $1 order by id`,
      [orderId],
    );
    const { store_id, ...rest } = order;
    return { storeId: store_id as string, data: { ...rest, items } };
  }

  async emitOrder(q: Tx | DatabaseService, event: WebhookEvent, orderId: string) {
    const endpoints = await q.many<{ id: string }>(
      `select e.id from webhook_endpoints e join orders o on o.store_id = e.store_id where o.id = $1 and e.is_active and $2 = any(e.events)`,
      [orderId, event],
    );
    if (!endpoints.length) return 0;
    const { storeId, data } = await this.orderPayload(q, orderId);
    const store = await q.one(`select id, slug::text as slug from stores where id = $1`, [storeId]);
    const payload = JSON.stringify({ event, created_at: new Date().toISOString(), store: { id: store.id, slug: store.slug }, data });
    for (const e of endpoints) {
      await q.exec(`insert into webhook_deliveries (endpoint_id, store_id, event, payload) values ($1, $2, $3, $4)`, [e.id, storeId, event, payload]);
    }
    return endpoints.length;
  }

  async processDeliveries(limit = 25) {
    const due = await this.db.many<{ id: string }>(
      `update webhook_deliveries set next_attempt_at = now() + interval '5 minutes'
       where id in (select id from webhook_deliveries where status = 'pending' and next_attempt_at <= now() order by next_attempt_at limit $1 for update skip locked)
       returning id`,
      [limit],
    );
    for (const d of due) await this.deliver(Number(d.id));
    return due.length;
  }

  private async deliver(id: number) {
    const row = await this.db.maybeOne<{ id: string; event: string; payload: unknown; attempts: number; url: string; secret: string; is_active: boolean }>(
      `select d.id, d.event, d.payload, d.attempts, e.url, e.secret, e.is_active from webhook_deliveries d join webhook_endpoints e on e.id = d.endpoint_id where d.id = $1`,
      [id],
    );
    if (!row) return;
    const attempts = row.attempts + 1;
    let status: number | null = null;
    let error: string | null = null;
    try {
      await this.assertSafeUrl(row.url);
      const body = JSON.stringify(row.payload);
      const timestamp = String(Math.floor(Date.now() / 1000));
      const res = await fetch(row.url, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: {
          'content-type': 'application/json',
          'user-agent': 'StoreKholo-Webhooks/1.0',
          'x-storekholo-event': row.event,
          'x-storekholo-delivery': String(row.id),
          'x-storekholo-timestamp': timestamp,
          'x-storekholo-signature': `sha256=${signPayload(row.secret, timestamp, body)}`,
        },
        body,
      });
      status = res.status;
      await res.body?.cancel().catch(() => undefined);
      if (status < 200 || status >= 300) error = `The server answered ${status}`;
    } catch (e) {
      error = e instanceof BadRequestException ? String(e.message) : (e as Error).name === 'TimeoutError' ? 'No answer within 8 seconds' : (e as Error).message.slice(0, 200);
    }
    if (!error) {
      await this.db.exec(`update webhook_deliveries set status = 'delivered', attempts = $2, last_status = $3, last_error = null, delivered_at = now() where id = $1`, [id, attempts, status]);
      return;
    }
    const failed = attempts >= MAX_ATTEMPTS || row.event === 'ping';
    await this.db.exec(
      `update webhook_deliveries set status = $2, attempts = $3, last_status = $4, last_error = $5, next_attempt_at = now() + make_interval(mins => $6::int) where id = $1`,
      [id, failed ? 'failed' : 'pending', attempts, status, error, BACKOFF_MINUTES[Math.min(attempts - 1, BACKOFF_MINUTES.length - 1)]],
    );
    if (failed && row.event !== 'ping') this.logger.warn(`Webhook delivery ${id} failed after ${attempts} attempts: ${error}`);
  }

  async retry(storeId: string, deliveryId: string) {
    const row = await this.db.maybeOne(
      `update webhook_deliveries set status = 'pending', next_attempt_at = now() where id = $1 and store_id = $2 and status = 'failed' and event <> 'ping' returning id`,
      [deliveryId, storeId],
    );
    if (!row) throw new NotFoundException('There is no failed delivery to retry.');
    await this.deliver(Number(row.id));
    return this.db.one(`select id, event, status, attempts, last_status, last_error, created_at, delivered_at from webhook_deliveries where id = $1`, [row.id]);
  }
}
