import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { promises as dns } from 'dns';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/auth.decorators';
import { AuthGuard } from '../../common/auth/auth.guard';
import { DatabaseService } from '../../common/database/database.service';
import { QueryBuilder } from '../../common/database/sql';
import { orderBy, pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';
import { StoreContext, StoreResolver } from '../../common/store/store-context';
import { formatMoney } from '../../common/utils/money';
import { AppConfig } from '../../config/app-config';
import { PlatformSettingsService, SettingsService } from '../content/settings.service';
import { EmailService } from '../email/email.service';
import { StorageService } from '../media/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { defaultStoreSettings, PRIVATE_SETTINGS } from './store-defaults';

export const DEFAULT_MAX_STORES = 3;
const HOSTNAME = /^(?=.{4,253}$)(?!-)(?:[a-z0-9-]{1,63}\.)+[a-z]{2,63}$/;

export interface PaymentSubmission {
  planId: string;
  method: string;
  reference?: string;
  amount: number;
}

export interface StoreFilters extends PageQueryDto {
  status?: string;
  attention?: string;
}

@Injectable()
export class PlatformService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PlatformService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfig,
    private readonly settings: SettingsService,
    private readonly platformSettings: PlatformSettingsService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly resolver: StoreResolver,
    private readonly guard: AuthGuard,
  ) {}

  onModuleInit() {
    if (this.config.env.NODE_ENV === 'test' || this.config.env.SERVERLESS) return;
    this.timer = setInterval(() => void this.sweep().catch((e: Error) => this.logger.warn(`Subscription sweep failed: ${e.message}`)), 30 * 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private links(slug: string) {
    const dashboard = this.config.dashboardUrl(slug);
    return { dashboardUrl: dashboard, billingUrl: `${dashboard}/billing`, reviewUrl: `${this.config.platformUrl}/platform/payments` };
  }

  private money(amount: number, currency: string) {
    return formatMoney(amount, currency, currency === 'PKR' ? 'en-PK' : 'en-US');
  }

  async publicInfo() {
    const [platform, plans] = await Promise.all([
      this.platformSettings.get('platform'),
      this.db.many(`select id, name, description, price, currency, duration_days, max_products, max_staff, custom_domain, is_trial, features from plans where is_active order by sort_order, price`),
    ]);
    return { platform, plans, rootDomain: this.config.env.PLATFORM_ROOT_DOMAIN };
  }

  async storeAllowance(userId: string) {
    const limits = await this.platformSettings.get<{ maxStoresPerOwner?: number }>('limits');
    const row = await this.db.one<{ count: number; max_stores: number | null; trial_used_at: string | null }>(
      `select (select count(*)::int from stores where owner_id = $1) as count, max_stores, trial_used_at from profiles where id = $1`,
      [userId],
      'User',
    );
    const limit = row.max_stores ?? Number(limits.maxStoresPerOwner ?? DEFAULT_MAX_STORES);
    return { count: row.count, limit, trial_used_at: row.trial_used_at, remaining: Math.max(0, limit - row.count) };
  }

  async slugAvailable(slug: string) {
    const value = slug.trim().toLowerCase();
    if (StoreResolver.isReservedSlug(value)) return { slug: value, available: false, reason: 'Use 3–40 lowercase letters, numbers or dashes. Some names are reserved.' };
    const taken = await this.db.maybeOne(`select 1 from stores where slug = $1`, [value]);
    return { slug: value, available: !taken, reason: taken ? 'This address is already taken.' : null };
  }

  async createStore(user: AuthUser, dto: { name: string; slug: string; planId: string; currency?: string }) {
    const check = await this.slugAvailable(dto.slug);
    if (!check.available) throw new ConflictException(check.reason);
    const plan = await this.db.one(`select * from plans where id = $1 and is_active`, [dto.planId], 'Plan');
    const { count, limit, trial_used_at } = await this.storeAllowance(user.id);
    if (user.platformRole !== 'super_admin') {
      if (count >= limit) throw new ForbiddenException(limit === 0 ? 'Your account cannot open stores. Contact support.' : `You can own up to ${limit} ${limit === 1 ? 'store' : 'stores'}. Contact support if you need more.`);
      if (plan.is_trial && trial_used_at) throw new ForbiddenException('You have already used your free trial. Choose a paid plan for this store.');
    }
    const currency = (dto.currency ?? plan.currency ?? 'PKR').toUpperCase();
    const free = Number(plan.price) === 0;

    const store = await this.db.transaction(async (tx) => {
      const store = await tx.one(
        `insert into stores (slug, name, owner_id, plan_id, currency, status, current_period_end)
         values ($1, $2, $3, $4, $5, $6, case when $7 then now() + make_interval(days => $8::int) end) returning *`,
        [check.slug, dto.name.trim(), user.id, plan.id, currency, free ? 'active' : 'pending_payment', free, plan.duration_days],
      );
      await tx.exec(`insert into store_members (store_id, user_id, role) values ($1, $2, 'owner')`, [store.id, user.id]);
      if (plan.is_trial) await tx.exec(`update profiles set trial_used_at = coalesce(trial_used_at, now()) where id = $1`, [user.id]);
      await tx.exec(`insert into store_customers (store_id, user_id) values ($1, $2) on conflict do nothing`, [store.id, user.id]);
      for (const [key, value] of Object.entries(defaultStoreSettings(store.name, currency, user.email))) {
        await this.settings.set(store.id, key, value, !PRIVATE_SETTINGS.has(key), tx);
      }
      await tx.exec(
        `insert into shipping_methods (store_id, name, description, rate, free_over, min_days, max_days, sort_order) values
         ($1, 'Standard delivery', 'Tracked delivery', 0, null, 3, 5, 1)`,
        [store.id],
      );
      await this.notifications.notify({ audience: 'platform', type: 'store_created', title: `New store: ${store.name}`, body: `${store.slug} · ${user.email}`, link: `/platform/stores/${store.id}` }, tx);
      await this.audit.log({ storeId: store.id, actorId: user.id, action: 'create', entity: 'Store', entityId: store.id, data: { slug: store.slug, plan: plan.name } }, tx);
      return store;
    });
    this.resolver.invalidate();
    this.guard.invalidate(user.id);
    const urls = this.withUrls(store);
    const payload = {
      storeName: store.name, storeSlug: store.slug, planName: plan.name, ownerEmail: user.email,
      storefrontUrl: urls.storefrontUrl, ...this.links(store.slug),
      nextStep: free ? 'Your store is open. Add your first products and share your link.' : 'Choose how to pay for your plan and upload the receipt. We open your store as soon as we verify it.',
      statusLabel: free ? 'Open' : 'Waiting for payment',
    };
    await this.email.enqueue('platform_store_created', { email: user.email }, payload, this.db, null).catch((e) => this.logger.warn(`store_created email: ${(e as Error).message}`));
    await this.email.notifyPlatform('platform_new_store', { ...payload, reviewUrl: `${this.config.platformUrl}/platform/stores/${store.id}` }).catch((e) => this.logger.warn(`new_store email: ${(e as Error).message}`));
    return urls;
  }

  private async domainActivated(storeId: string) {
    const row = await this.db.maybeOne(
      `select s.name, s.slug::text as slug, s.custom_domain::text as domain, p.email::text as email from stores s left join profiles p on p.id = s.owner_id where s.id = $1`,
      [storeId],
    );
    if (row?.email && row.domain) {
      await this.email.enqueue('platform_domain_active', { email: row.email }, { storeName: row.name, domain: row.domain, domainUrl: `https://${row.domain}`, ...this.links(row.slug) }, this.db, null);
    }
  }

  private withUrls<T extends Record<string, any>>(store: T): T & { storefrontUrl: string; dashboardUrl: string } {
    return { ...store, storefrontUrl: this.config.storeUrl(store as unknown as { slug: string }), dashboardUrl: this.config.dashboardUrl(store.slug) };
  }

  async myStores(user: AuthUser) {
    const rows = await this.db.many(
      `select s.id, s.slug::text as slug, s.name, s.status, s.current_period_end, s.custom_domain::text as custom_domain, s.domain_status,
         m.role, p.name as plan_name,
         (select count(*)::int from products where store_id = s.id) as product_count,
         (select count(*)::int from orders where store_id = s.id) as order_count
       from store_members m join stores s on s.id = m.store_id left join plans p on p.id = s.plan_id
       where m.user_id = $1 order by s.created_at`,
      [user.id],
    );
    return rows.map((r) => this.withUrls(r));
  }

  async paymentMethods() {
    return this.platformSettings.get('payment_methods', { instructions: '', methods: [] });
  }

  async billing(store: StoreContext) {
    const [details, payments, plans, methods] = await Promise.all([
      this.db.one(
        `select s.id, s.slug::text as slug, s.name, s.status, s.current_period_end, s.suspended_reason, s.plan_id,
           p.name as plan_name, p.price as plan_price, p.currency as plan_currency, p.duration_days, p.is_trial,
           p.max_products, p.max_staff, coalesce(p.custom_domain, true) as custom_domain_allowed,
           (select count(*)::int from products where store_id = s.id and status <> 'archived') as product_count,
           (select count(*)::int from store_members m where m.store_id = s.id and m.user_id is distinct from s.owner_id) as staff_count
         from stores s left join plans p on p.id = s.plan_id where s.id = $1`,
        [store.id],
      ),
      this.db.many(
        `select sp.id, sp.amount, sp.currency, sp.method, sp.reference, sp.status, sp.review_note, sp.created_at, sp.reviewed_at,
           sp.period_end, p.name as plan_name, sp.receipt_path is not null as has_receipt
         from subscription_payments sp left join plans p on p.id = sp.plan_id where sp.store_id = $1 order by sp.created_at desc`,
        [store.id],
      ),
      this.db.many(`select id, name, description, price, currency, duration_days, max_products, max_staff, custom_domain, features from plans where is_active and not is_trial and price > 0 order by sort_order, price`),
      this.paymentMethods(),
    ]);
    return { store: details, payments, plans, paymentMethods: methods };
  }

  async submitPayment(store: StoreContext, user: AuthUser, dto: PaymentSubmission, file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Attach a screenshot or photo of your payment receipt.');
    const plan = await this.db.one(`select * from plans where id = $1 and is_active`, [dto.planId], 'Plan');
    if (plan.is_trial || Number(plan.price) === 0) throw new BadRequestException('The free trial cannot be renewed. Choose a paid plan.');
    const methods = await this.paymentMethods();
    const method = (methods.methods as { id: string; title: string }[]).find((m) => m.id === dto.method);
    if (!method) throw new BadRequestException('Choose one of the listed payment methods.');
    const pending = await this.db.maybeOne(`select 1 from subscription_payments where store_id = $1 and status = 'submitted'`, [store.id]);
    if (pending) throw new ConflictException('A payment is already waiting for review. You will be notified once it is checked.');
    const receipt = await this.storage.storeImage('payment-receipts', `stores/${store.id}`, file);
    const payment = await this.db.transaction(async (tx) => {
      const payment = await tx.one(
        `insert into subscription_payments (store_id, plan_id, submitted_by, amount, currency, method, reference, receipt_path)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning *`,
        [store.id, plan.id, user.id, dto.amount, plan.currency, method.title, dto.reference?.trim() || null, receipt.storagePath],
      );
      await tx.exec(`update stores set status = 'pending_review' where id = $1 and status = 'pending_payment'`, [store.id]);
      const payload = {
        storeName: store.name, storeSlug: store.slug, amount: this.money(dto.amount, plan.currency), method: method.title, planName: plan.name,
        reference: dto.reference || '—', ...this.links(store.slug),
      };
      await this.email.notifyPlatform('platform_payment_submitted', payload, tx);
      await this.notifications.notify({ audience: 'platform', type: 'payment_submitted', title: `Payment to verify: ${store.name}`, body: `${payload.amount} via ${method.title}`, link: '/platform/payments' }, tx);
      return payment;
    });
    this.resolver.invalidate();
    return payment;
  }

  async receipt(paymentId: string, user: AuthUser) {
    const payment = await this.db.one(`select store_id, receipt_path from subscription_payments where id = $1`, [paymentId], 'Payment');
    if (user.platformRole !== 'super_admin') {
      const owner = await this.db.maybeOne(`select 1 from store_members where store_id = $1 and user_id = $2 and role = 'owner'`, [payment.store_id, user.id]);
      if (!owner) throw new ForbiddenException();
    }
    if (!payment.receipt_path) throw new NotFoundException('No receipt was uploaded.');
    return this.storage.read('payment-receipts', payment.receipt_path);
  }

  async overview() {
    return this.db.one(
      `select (select count(*)::int from stores) as stores,
         (select count(*)::int from stores where status = 'active') as active_stores,
         (select count(*)::int from stores where status in ('pending_payment', 'pending_review')) as pending_stores,
         (select count(*)::int from stores where status = 'suspended') as suspended_stores,
         (select count(*)::int from subscription_payments where status = 'submitted') as payments_to_review,
         (select coalesce(sum(amount), 0) from subscription_payments where status = 'approved' and reviewed_at >= date_trunc('month', now())) as revenue_this_month,
         (select coalesce(sum(amount), 0) from subscription_payments where status = 'approved') as revenue_total,
         (select count(*)::int from profiles) as users,
         (select count(*)::int from orders) as orders,
         (select coalesce(sum(total), 0) from orders where payment_status in ('paid', 'partially_refunded')) as gmv,
         (select count(*)::int from stores where status = 'active' and current_period_end < now() + interval '7 days') as expiring_soon`,
    );
  }

  async listStores(filters: StoreFilters) {
    const qb = new QueryBuilder();
    qb.whereIf(filters.status, `s.status = ?::store_status`);
    if (filters.attention === 'receipt') qb.where(`exists (select 1 from subscription_payments sp where sp.store_id = s.id and sp.status = 'submitted')`);
    if (filters.attention === 'expiring') qb.where(`s.status = 'active' and s.current_period_end < now() + interval '7 days'`);
    if (filters.q) qb.where(`(s.name ilike ? or s.slug::text ilike ? or s.custom_domain::text ilike ? or o.email::text ilike ?)`, ...Array(4).fill(`%${filters.q}%`));
    const { limit, offset } = pageWindow(filters);
    const rows = await this.db.many(
      `select s.id, s.slug::text as slug, s.name, s.status, s.current_period_end, s.custom_domain::text as custom_domain, s.domain_status, s.created_at,
         o.email as owner_email, o.full_name as owner_name, p.name as plan_name,
         (select count(*)::int from products where store_id = s.id) as product_count,
         (select count(*)::int from orders where store_id = s.id) as order_count,
         (select count(*)::int from subscription_payments where store_id = s.id and status = 'submitted') as pending_payments,
         count(*) over() as total_count
       from stores s left join profiles o on o.id = s.owner_id left join plans p on p.id = s.plan_id
       ${qb.whereSql}
       order by ${orderBy(filters.sort, filters.direction, { created: 's.created_at', name: 's.name', period: 's.current_period_end' }, 's.created_at desc')}
       limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows.map((r) => this.withUrls(r)) as { total_count?: number }[], filters);
  }

  storeNotes(storeId: string) {
    return this.db.many(
      `select n.id, n.body, n.created_at, p.email as author_email, p.full_name as author_name
       from platform_store_notes n left join profiles p on p.id = n.author_id where n.store_id = $1 order by n.created_at desc limit 200`,
      [storeId],
    );
  }

  async addStoreNote(storeId: string, body: string, actor: AuthUser) {
    await this.db.one(`select id from stores where id = $1`, [storeId], 'Store');
    const note = await this.db.one(`insert into platform_store_notes (store_id, author_id, body) values ($1, $2, $3) returning id`, [storeId, actor.id, body.trim()]);
    await this.audit.log({ storeId, actorId: actor.id, action: 'add_note', entity: 'StoreNote', entityId: note.id });
    return this.storeNotes(storeId);
  }

  async deleteStoreNote(storeId: string, noteId: string, actor: AuthUser) {
    const removed = await this.db.maybeOne(`delete from platform_store_notes where id = $1 and store_id = $2 returning id`, [noteId, storeId]);
    if (!removed) throw new NotFoundException('Note not found');
    await this.audit.log({ storeId, actorId: actor.id, action: 'delete_note', entity: 'StoreNote', entityId: noteId });
  }

  async platformAudit(filters: PageQueryDto & { storeId?: string }) {
    const qb = new QueryBuilder();
    qb.whereIf(filters.storeId, `a.store_id = ?::uuid`);
    if (filters.q) qb.where(`(a.action ilike ? or a.entity ilike ? or pr.email::text ilike ? or s.name ilike ?)`, ...Array(4).fill(`%${filters.q}%`));
    const { limit, offset } = pageWindow(filters);
    const rows = await this.db.many(
      `select a.id, a.action, a.entity, a.entity_id, a.ip::text as ip, a.created_at, pr.email as actor_email, pr.full_name as actor_name,
         a.store_id, s.name as store_name, s.slug::text as store_slug, count(*) over() as total_count
       from audit_logs a left join profiles pr on pr.id = a.actor_id left join stores s on s.id = a.store_id
       ${qb.whereSql}
       order by a.created_at desc limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows as { total_count?: number }[], filters);
  }

  async storeDetail(id: string) {
    const store = await this.db.one(
      `select s.*, s.slug::text as slug, s.custom_domain::text as custom_domain, o.email as owner_email, o.full_name as owner_name, p.name as plan_name
       from stores s left join profiles o on o.id = s.owner_id left join plans p on p.id = s.plan_id where s.id = $1`,
      [id],
      'Store',
    );
    const [members, payments, stats] = await Promise.all([
      this.db.many(`select m.user_id, m.role, p.email, p.full_name from store_members m join profiles p on p.id = m.user_id where m.store_id = $1`, [id]),
      this.db.many(`select sp.*, p.name as plan_name, sp.receipt_path is not null as has_receipt from subscription_payments sp left join plans p on p.id = sp.plan_id where sp.store_id = $1 order by sp.created_at desc`, [id]),
      this.db.one(
        `select (select count(*)::int from products where store_id = $1) as products,
           (select count(*)::int from orders where store_id = $1) as orders,
           (select coalesce(sum(total), 0) from orders where store_id = $1 and payment_status in ('paid', 'partially_refunded')) as revenue,
           (select count(*)::int from store_customers where store_id = $1) as customers`,
        [id],
      ),
    ]);
    return { ...this.withUrls(store), members, payments, stats };
  }

  async updateStore(id: string, dto: { status?: string; planId?: string | null; currentPeriodEnd?: string | null; extendDays?: number; suspendedReason?: string | null; domainStatus?: string }, actor: AuthUser) {
    const store = await this.db.one(`select * from stores where id = $1`, [id], 'Store');
    await this.db.transaction(async (tx) => {
      if (dto.planId) await tx.one(`select id from plans where id = $1`, [dto.planId], 'Plan');
      await tx.exec(
        `update stores set
           status = coalesce($2::store_status, status),
           plan_id = case when $3 then $4::uuid else plan_id end,
           current_period_end = case when $5 then $6::timestamptz else current_period_end end,
           suspended_reason = case when $7 then $8 else suspended_reason end,
           domain_status = coalesce($9::domain_status, domain_status)
         where id = $1`,
        [id, dto.status ?? null, dto.planId !== undefined, dto.planId ?? null, dto.currentPeriodEnd !== undefined, dto.currentPeriodEnd ?? null,
          dto.suspendedReason !== undefined, dto.suspendedReason ?? null, dto.domainStatus ?? null],
      );
      if (dto.extendDays) {
        await tx.exec(
          `update stores set current_period_end = greatest(coalesce(current_period_end, now()), now()) + make_interval(days => $2::int),
             status = case when status in ('pending_payment', 'pending_review', 'suspended') then 'active'::store_status else status end, expiry_reminded_at = null
           where id = $1`,
          [id, dto.extendDays],
        );
      }
      if (dto.status === 'suspended' && store.status !== 'suspended') {
        const owner = await tx.maybeOne(`select email from profiles where id = $1`, [store.owner_id]);
        if (owner) await this.email.enqueue('platform_store_suspended', { email: owner.email }, { storeName: store.name, reason: dto.suspendedReason || 'Your store has been paused by the platform team.', ...this.links(store.slug) }, tx, null);
      }
    });
    this.resolver.invalidate();
    if (dto.domainStatus === 'active' && store.domain_status !== 'active') await this.domainActivated(id);
    await this.audit.log({ storeId: id, actorId: actor.id, action: 'platform_update', entity: 'Store', entityId: id, data: dto });
    return this.storeDetail(id);
  }

  async deleteOwnStore(store: StoreContext, actor: AuthUser, confirm: string) {
    if (store.ownerId !== actor.id) throw new ForbiddenException('Only the store owner can delete this store.');
    if (confirm.trim().toLowerCase() !== store.slug.toLowerCase()) throw new BadRequestException('Type the store address exactly to confirm.');
    await this.db.one(`delete from stores where id = $1 and owner_id = $2 returning id`, [store.id, actor.id], 'Store');
    this.resolver.invalidate();
    this.guard.invalidate(actor.id);
    await this.audit.log({ actorId: actor.id, action: 'delete', entity: 'Store', entityId: store.id, data: { slug: store.slug, by: 'owner' } });
    await this.notifications.notify({ audience: 'platform', type: 'store_deleted', title: `Store deleted: ${store.name}`, body: `${store.slug} · deleted by its owner ${actor.email ?? ''}`.trim() }).catch(() => undefined);
  }

  async deleteStore(id: string, actor: AuthUser) {
    await this.db.one(`delete from stores where id = $1 returning id`, [id], 'Store');
    this.resolver.invalidate();
    await this.audit.log({ actorId: actor.id, action: 'delete', entity: 'Store', entityId: id });
  }

  async listPayments(query: PageQueryDto & { status?: string }) {
    const qb = new QueryBuilder();
    qb.whereIf(query.status, `sp.status = ?::subscription_payment_status`);
    if (query.q) qb.where(`(s.name ilike ? or s.slug::text ilike ? or sp.reference ilike ?)`, `%${query.q}%`, `%${query.q}%`, `%${query.q}%`);
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select sp.id, sp.amount, sp.currency, sp.method, sp.reference, sp.status, sp.review_note, sp.created_at, sp.reviewed_at, sp.period_end,
         sp.receipt_path is not null as has_receipt, s.id as store_id, s.name as store_name, s.slug::text as store_slug, s.status as store_status,
         p.name as plan_name, p.price as plan_price, u.email as submitted_by_email, count(*) over() as total_count
       from subscription_payments sp join stores s on s.id = sp.store_id left join plans p on p.id = sp.plan_id left join profiles u on u.id = sp.submitted_by
       ${qb.whereSql} order by ${query.sort ? orderBy(query.sort, query.direction, { created: 'sp.created_at', amount: 'sp.amount', store: 's.name', status: 'sp.status' }, 'sp.created_at desc') : `sp.status = 'submitted' desc, sp.created_at desc`} limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows, query);
  }

  async reviewPayment(id: string, decision: 'approve' | 'reject', note: string | undefined, actor: AuthUser) {
    const result = await this.db.transaction(async (tx) => {
      const payment = await tx.one(`select * from subscription_payments where id = $1 for update`, [id], 'Payment');
      if (payment.status !== 'submitted') throw new ConflictException('This payment has already been reviewed.');
      const store = await tx.one(`select * from stores where id = $1 for update`, [payment.store_id]);
      const plan = await tx.one(`select * from plans where id = $1`, [payment.plan_id ?? store.plan_id], 'Plan');
      const owner = await tx.maybeOne<{ email: string }>(`select email::text as email from profiles where id = $1`, [store.owner_id]);
      const links = this.links(store.slug);
      if (decision === 'reject') {
        await tx.exec(`update subscription_payments set status = 'rejected', review_note = $2, reviewed_by = $3, reviewed_at = now() where id = $1`, [id, note ?? null, actor.id]);
        await tx.exec(`update stores set status = 'pending_payment' where id = $1 and status = 'pending_review'`, [store.id]);
        if (owner) await this.email.enqueue('platform_payment_rejected', { email: owner.email }, { storeName: store.name, note: note || 'The payment details did not match our records.', ...links }, tx, null);
        await this.notifications.notify({ storeId: store.id, audience: 'admin', type: 'billing', title: 'Your payment could not be verified', body: note, link: 'billing' }, tx);
        return { status: 'rejected' };
      }
      const period = await tx.one<{ start: string; end: string }>(
        `select greatest(coalesce($1::timestamptz, now()), now()) as start, greatest(coalesce($1::timestamptz, now()), now()) + make_interval(days => $2::int) as "end"`,
        [store.current_period_end, plan.duration_days],
      );
      await tx.exec(
        `update subscription_payments set status = 'approved', review_note = $2, reviewed_by = $3, reviewed_at = now(), period_start = $4, period_end = $5 where id = $1`,
        [id, note ?? null, actor.id, period.start, period.end],
      );
      await tx.exec(`update stores set status = 'active', plan_id = $2, current_period_end = $3, suspended_reason = null, expiry_reminded_at = null where id = $1`, [store.id, plan.id, period.end]);
      const periodEnd = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date(period.end));
      if (owner) await this.email.enqueue('platform_payment_approved', { email: owner.email }, { storeName: store.name, planName: plan.name, periodEnd, ...links }, tx, null);
      await this.notifications.notify({ storeId: store.id, audience: 'admin', type: 'billing', title: `Payment approved · active until ${periodEnd}`, link: 'billing' }, tx);
      return { status: 'approved', periodEnd: period.end };
    });
    this.resolver.invalidate();
    await this.audit.log({ actorId: actor.id, action: `payment_${decision}`, entity: 'SubscriptionPayment', entityId: id, data: { note } });
    return result;
  }

  async users(query: PageQueryDto) {
    const qb = new QueryBuilder();
    if (query.q) qb.where(`(p.email::text ilike ? or p.full_name ilike ?)`, `%${query.q}%`, `%${query.q}%`);
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select p.id, p.email, p.full_name, p.platform_role, p.status, p.created_at, p.max_stores, p.trial_used_at,
         (select count(*)::int from store_members m where m.user_id = p.id and m.role = 'owner') as stores_owned,
         count(*) over() as total_count
       from profiles p ${qb.whereSql} order by ${orderBy(query.sort, query.direction, { created: 'p.created_at', email: 'p.email', name: 'p.full_name', stores: 'stores_owned' }, 'p.created_at desc')} limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    let twoStep: Set<string> | null = null;
    try {
      const factors = await this.db.many<{ user_id: string }>(`select distinct user_id from auth.mfa_factors where user_id = any($1::uuid[]) and status::text = 'verified'`, [rows.map((r) => r.id)]);
      twoStep = new Set(factors.map((f) => f.user_id));
    } catch {
      twoStep = null;
    }
    return toPage(rows.map((r) => ({ ...r, two_step: twoStep ? twoStep.has(r.id) : null })) as { total_count?: number }[], query);
  }

  async resetTwoStep(userId: string, actor: AuthUser) {
    await this.db.one(`select id from profiles where id = $1`, [userId], 'User');
    let removed = 0;
    try {
      const rows = await this.db.many(`delete from auth.mfa_factors where user_id = $1 returning id`, [userId]);
      removed = rows.length;
    } catch (error) {
      throw new BadRequestException(`Two-step sign-in could not be turned off from here (${(error as Error).message}). Remove the factor in the Supabase dashboard under Authentication, Users.`);
    }
    await this.audit.log({ actorId: actor.id, action: 'reset_two_step', entity: 'User', entityId: userId, data: { removed } });
    return { removed };
  }

  async updateUser(id: string, dto: { platformRole?: string; status?: string; maxStores?: number | null }, actor: AuthUser) {
    if (id === actor.id && (dto.platformRole !== undefined || dto.status !== undefined)) throw new ForbiddenException('You cannot change your own platform access.');
    await this.db.one(
      `update profiles set platform_role = coalesce($2, platform_role), status = coalesce($3::account_status, status),
         max_stores = case when $4 then $5::int else max_stores end where id = $1 returning id`,
      [id, dto.platformRole ?? null, dto.status ?? null, dto.maxStores !== undefined, dto.maxStores ?? null],
      'User',
    );
    this.guard.invalidate(id);
    await this.audit.log({ actorId: actor.id, action: 'platform_user_update', entity: 'User', entityId: id, data: dto });
  }

  async domain(store: StoreContext) {
    const row = await this.db.one<{ custom_domain: string | null; domain_status: string; domain_checked_at: string | null; slug: string; allowed: boolean }>(
      `select s.custom_domain::text as custom_domain, s.domain_status, s.domain_checked_at, s.slug::text as slug, coalesce(p.custom_domain, true) as allowed
       from stores s left join plans p on p.id = s.plan_id where s.id = $1`,
      [store.id],
    );
    return {
      ...row,
      defaultUrl: this.config.storeUrl({ slug: row.slug }),
      target: this.config.cnameTarget,
      instructions: row.custom_domain ? this.instructions(row.custom_domain) : null,
      automaticSsl: Boolean(this.config.env.CLOUDFLARE_API_TOKEN && this.config.env.CLOUDFLARE_ZONE_ID),
    };
  }

  private instructions(domain: string) {
    const apex = domain.split('.').length === 2;
    return [
      { type: 'CNAME', name: apex ? 'www' : domain.split('.')[0], value: this.config.cnameTarget, note: apex ? 'Point www to your store.' : 'Point this subdomain to your store.' },
      ...(apex ? [{ type: 'CNAME (flattened) or ALIAS', name: '@', value: this.config.cnameTarget, note: 'If your DNS provider supports CNAME flattening or ALIAS records. Otherwise forward the root domain to www.' }] : []),
    ];
  }

  async setDomain(store: StoreContext, raw: string, actor: AuthUser) {
    const domain = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
    if (!HOSTNAME.test(domain)) throw new BadRequestException('Enter a domain like mystore.com or shop.mybrand.pk.');
    const root = this.config.env.PLATFORM_ROOT_DOMAIN.toLowerCase();
    if (domain === root || domain.endsWith(`.${root}`)) throw new BadRequestException(`Your store already has a free ${root} address.`);
    const row = await this.domain(store);
    if (!row.allowed) throw new ForbiddenException('Your plan does not include a custom domain. Upgrade to connect one.');
    const taken = await this.db.maybeOne(`select 1 from stores where custom_domain = $1 and id <> $2`, [domain, store.id]);
    if (taken) throw new ConflictException('This domain is already connected to another store.');
    await this.db.exec(`update stores set custom_domain = $2, domain_status = 'pending', domain_provider_id = null, domain_checked_at = null where id = $1`, [store.id, domain]);
    this.resolver.invalidate();
    await this.audit.log({ storeId: store.id, actorId: actor.id, action: 'set_domain', entity: 'Store', entityId: store.id, data: { domain } });
    return this.domain(store);
  }

  async removeDomain(store: StoreContext, actor: AuthUser) {
    const row = await this.db.one(`select domain_provider_id from stores where id = $1`, [store.id]);
    if (row.domain_provider_id) await this.cloudflare('DELETE', `/custom_hostnames/${row.domain_provider_id}`).catch(() => undefined);
    await this.db.exec(`update stores set custom_domain = null, domain_status = 'none', domain_provider_id = null where id = $1`, [store.id]);
    this.resolver.invalidate();
    await this.audit.log({ storeId: store.id, actorId: actor.id, action: 'remove_domain', entity: 'Store', entityId: store.id });
    return this.domain(store);
  }

  async domainsOverview() {
    const rows = await this.db.many(
      `select s.id, s.name, s.slug::text as slug, s.custom_domain::text as custom_domain, s.domain_status, s.domain_checked_at, p.email::text as owner_email, pl.name as plan_name
       from stores s left join profiles p on p.id = s.owner_id left join plans pl on pl.id = s.plan_id
       where s.custom_domain is not null order by (s.domain_status = 'active'), s.domain_checked_at desc nulls first limit 500`,
    );
    const env = this.config.env;
    return {
      domains: rows,
      setup: {
        rootDomain: env.PLATFORM_ROOT_DOMAIN,
        freeAddress: this.config.storeUrl({ slug: 'yourstore' }),
        target: this.config.cnameTarget,
        automaticSsl: Boolean(env.CLOUDFLARE_API_TOKEN && env.CLOUDFLARE_ZONE_ID),
      },
    };
  }

  async checkDomainFor(storeId: string) {
    const store = await this.db.one<{ id: string; slug: string }>(`select id, slug::text as slug from stores where id = $1`, [storeId], 'Store');
    return this.checkDomain(store as unknown as StoreContext);
  }

  private async pointsToPlatform(domain: string) {
    const target = this.config.cnameTarget.toLowerCase();
    const names = [domain, `www.${domain}`];
    for (const name of names) {
      const cname = await dns.resolveCname(name).catch(() => [] as string[]);
      if (cname.some((c) => c.toLowerCase().replace(/\.$/, '') === target)) return true;
    }
    const [mine, theirs] = await Promise.all([dns.resolve4(target).catch(() => [] as string[]), dns.resolve4(domain).catch(() => [] as string[])]);
    return mine.length > 0 && theirs.some((ip) => mine.includes(ip));
  }

  private async cloudflare(method: string, path: string, body?: unknown) {
    const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ZONE_ID: zone } = this.config.env;
    if (!token || !zone) return null;
    const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await response.json().catch(() => ({}))) as { success?: boolean; result?: any; errors?: { message: string }[] };
    if (!response.ok || !json.success) throw new BadRequestException(json.errors?.[0]?.message ?? 'Cloudflare rejected the request.');
    return json.result;
  }

  async checkDomain(store: StoreContext) {
    const row = await this.db.one(`select custom_domain::text as domain, domain_provider_id, domain_status from stores where id = $1`, [store.id]);
    if (!row.domain) throw new BadRequestException('Add a domain first.');
    const ok = await this.pointsToPlatform(row.domain);
    let status = ok ? 'verified' : 'pending';
    let providerId = row.domain_provider_id as string | null;
    if (ok && this.config.env.CLOUDFLARE_API_TOKEN) {
      if (!providerId) {
        const created = await this.cloudflare('POST', '/custom_hostnames', { hostname: row.domain, ssl: { method: 'http', type: 'dv' } });
        providerId = created?.id ?? null;
      }
      if (providerId) {
        const state = await this.cloudflare('GET', `/custom_hostnames/${providerId}`);
        if (state?.status === 'active' && state?.ssl?.status === 'active') status = 'active';
      }
    }
    await this.db.exec(`update stores set domain_status = $2::domain_status, domain_provider_id = $3, domain_checked_at = now() where id = $1`, [store.id, status, providerId]);
    this.resolver.invalidate();
    if (status === 'active' && row.domain_status !== 'active') await this.domainActivated(store.id);
    return { ...(await this.domain(store)), dnsOk: ok };
  }

  async sweep() {
    const graceDays = this.config.env.STORE_GRACE_DAYS;
    const expired = await this.db.many(
      `update stores set status = 'suspended', suspended_reason = 'Your plan has ended. Renew to reopen your store.'
       where status = 'active' and current_period_end is not null and current_period_end < now() - make_interval(days => $1::int)
       returning id, name, slug::text as slug, owner_id`,
      [graceDays],
    );
    for (const store of expired) {
      const owner = await this.db.maybeOne<{ email: string }>(`select email::text as email from profiles where id = $1`, [store.owner_id]);
      if (owner) await this.email.enqueue('platform_store_suspended', { email: owner.email }, { storeName: store.name, reason: 'Your plan has ended. Renew to reopen your store.', ...this.links(store.slug) }, this.db, null);
    }
    const expiring = await this.db.many(
      `update stores s set expiry_reminded_at = now() from plans p
       where p.id = s.plan_id and s.status = 'active' and s.expiry_reminded_at is null and s.current_period_end between now() and now() + interval '5 days'
       returning s.id, s.name, s.slug::text as slug, s.owner_id, s.current_period_end, p.name as plan_name`,
    );
    for (const store of expiring) {
      const owner = await this.db.maybeOne<{ email: string }>(`select email::text as email from profiles where id = $1`, [store.owner_id]);
      const periodEnd = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date(store.current_period_end));
      if (owner) await this.email.enqueue('platform_store_expiring', { email: owner.email }, { storeName: store.name, planName: store.plan_name, periodEnd, ...this.links(store.slug) }, this.db, null);
    }
    if (expired.length) this.resolver.invalidate();
    return { suspended: expired.length, reminded: expiring.length };
  }

  async platformNotifications(query: PageQueryDto) {
    return this.notifications.list('platform', null, null, query);
  }

  getSetting(key: string) {
    return this.platformSettings.get(key);
  }

  setSetting(key: string, value: unknown) {
    return this.platformSettings.set(key, value);
  }
}
