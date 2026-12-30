import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { DatabaseService, Tx } from '../../common/database/database.service';
import { QueryBuilder } from '../../common/database/sql';
import { orderBy, pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';
import { formatMoney } from '../../common/utils/money';
import { AppConfig } from '../../config/app-config';
import { SettingsService } from '../content/settings.service';
import { addressBlock, itemsTable, orderProgress, summaryTable } from '../email/email-layout';
import { EmailService } from '../email/email.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { GatewayRegistry } from '../payments/gateway.registry';
import { StorageService } from '../media/storage.service';
import { DevelopersService } from '../developers/developers.service';
import { StorePaymentSettings, TRANSFER_LABELS, TRANSFER_TYPES, TransferType } from './store-payments';

export type OrderStatus = 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded' | 'partially_refunded';

export const STATUS_FLOW: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
  partially_refunded: ['processing', 'shipped', 'delivered'],
};

const STATUS_LABELS: Record<string, string> = {
  confirmed: 'confirmed', processing: 'being prepared', shipped: 'shipped', delivered: 'delivered', cancelled: 'cancelled', refunded: 'refunded',
};

const STATUS_MESSAGES: Record<string, string> = {
  confirmed: 'Your order is confirmed and will be prepared shortly.',
  processing: 'We are carefully preparing your order for dispatch.',
  delivered: 'Your order has been delivered. We hope it is everything you expected.',
  cancelled: 'Your order has been cancelled. If a payment was taken it will be refunded.',
};

export interface OrderFilters extends PageQueryDto {
  status?: string;
  paymentStatus?: string;
  receipt?: string;
  fulfillmentStatus?: string;
  from?: string;
  to?: string;
  userId?: string;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly inventory: InventoryService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly gateways: GatewayRegistry,
    private readonly settings: SettingsService,
    private readonly config: AppConfig,
    private readonly storage: StorageService,
    private readonly developers: DevelopersService,
  ) {}

  async storeRow(storeId: string, tx: Tx = this.db) {
    return tx.one<{ slug: string; custom_domain: string | null; domain_status: string }>(
      `select slug::text as slug, custom_domain::text as custom_domain, domain_status from stores where id = $1`,
      [storeId],
      'Store',
    );
  }

  async storeUrl(storeId: string, tx: Tx = this.db) {
    return this.config.storeUrl(await this.storeRow(storeId, tx));
  }

  async money(storeId: string, amount: number, currency: string) {
    const store = await this.settings.store(storeId);
    return formatMoney(amount, currency, store.locale || 'en-US');
  }

  async assertInStore(storeId: string, orderId: string) {
    await this.db.one(`select id from orders where id = $1 and store_id = $2`, [orderId, storeId], 'Order');
  }

  async emailPayload(order: Record<string, any>, tx: Tx = this.db) {
    const items = await tx.many(`select title, variant_title, quantity, total from order_items where order_id = $1`, [order.id]);
    const money = (value: number) => this.money(order.store_id, value, order.currency);
    const formatted = await Promise.all(items.map(async (i) => ({ title: i.title, variantTitle: i.variant_title, quantity: i.quantity, total: await money(i.total) })));
    const store = await this.storeRow(order.store_id, tx);
    const lines: { label: string; value: string; total?: boolean }[] = [{ label: 'Subtotal', value: await money(order.subtotal) }];
    if (Number(order.discount_total) > 0) lines.push({ label: `Discount${order.discount_code ? ` (${order.discount_code})` : ''}`, value: `− ${await money(order.discount_total)}` });
    lines.push({ label: order.shipping_method_name ? `Shipping · ${order.shipping_method_name}` : 'Shipping', value: Number(order.shipping_total) > 0 ? await money(order.shipping_total) : 'Free' });
    if (Number(order.tax_total) > 0) lines.push({ label: 'Tax', value: await money(order.tax_total) });
    lines.push({ label: 'Total', value: await money(order.total), total: true });
    const address = (order.shipping_address ?? {}) as Record<string, unknown>;
    const gateway = this.gateways.find(order.payment_provider);
    return {
      orderNumber: order.number,
      name: typeof address.fullName === 'string' ? address.fullName.split(' ')[0] : '',
      customerName: address.fullName ?? '',
      phone: address.phone ?? '',
      total: await money(order.total),
      email: order.email,
      paymentMethod: gateway?.label ?? order.payment_provider,
      placedAt: new Date(order.placed_at ?? order.created_at ?? Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      orderUrl: `${this.config.storeUrl(store)}/orders/${order.access_token}`,
      adminUrl: `${this.config.dashboardUrl(store.slug)}/orders/${order.id}`,
      itemsTable: itemsTable(formatted),
      summaryTable: summaryTable(lines),
      shippingAddress: addressBlock(address),
      progress: orderProgress(order.status),
    };
  }

  addEvent(tx: Tx, orderId: string, type: string, message: string, actorId: string | null = null, visible = true) {
    return tx.exec(`insert into order_events (order_id, type, message, actor_id, is_customer_visible) values ($1, $2, $3, $4, $5)`, [
      orderId, type, message, actorId, visible,
    ]);
  }

  async detail(storeId: string, id: string): Promise<Record<string, any>> {
    const order: Record<string, any> = await this.db.one(
      `select o.*, pr.full_name as customer_name from orders o left join profiles pr on pr.id = o.user_id where o.id = $1 and o.store_id = $2`,
      [id, storeId],
      'Order',
    );
    const [items, events, payments, refunds] = await Promise.all([
      this.db.many(`select * from order_items where order_id = $1 order by title`, [id]),
      this.db.many(`select e.*, pr.email as actor_email from order_events e left join profiles pr on pr.id = e.actor_id where order_id = $1 order by created_at`, [id]),
      this.db.many(`select id, provider, provider_reference, amount, currency, status, failure_reason, created_at, updated_at from payments where order_id = $1 order by created_at`, [id]),
      this.db.many(`select * from refunds where order_id = $1 order by created_at`, [id]),
    ]);
    const { receipt_path, ...rest } = order;
    return { ...rest, has_receipt: Boolean(receipt_path), paymentMethodLabel: TRANSFER_LABELS[order.payment_method as TransferType] ?? (order.payment_method === 'cod' ? 'Cash on delivery' : null), items, events, payments, refunds, allowedTransitions: STATUS_FLOW[order.status as OrderStatus] ?? [] };
  }

  async publicView(where: string, params: unknown[]) {
    const order = await this.db.one(
      `select id, number, email, status, payment_status, fulfillment_status, currency, subtotal, discount_total, shipping_total, tax_total,
         total, refunded_total, discount_code, shipping_method_name, shipping_address, payment_provider, carrier, tracking_number, tracking_url,
         access_token, placed_at, paid_at, shipped_at, delivered_at, cancelled_at, store_id,
         payment_method, receipt_status, receipt_reference, receipt_note, receipt_uploaded_at
       from orders where ${where}`,
      params,
      'Order',
    );
    const [items, events] = await Promise.all([
      this.db.many(`select id, product_id, title, variant_title, sku, image_url, unit_price, quantity, total from order_items where order_id = $1`, [order.id]),
      this.db.many(`select type, message, created_at from order_events where order_id = $1 and is_customer_visible order by created_at`, [order.id]),
    ]);
    const { id, store_id, ...rest } = order;
    const transfer = TRANSFER_TYPES.includes(order.payment_method as TransferType);
    const paymentAccounts = transfer && order.payment_status !== 'paid' && order.status !== 'cancelled'
      ? ((await this.settings.get<StorePaymentSettings>(store_id, 'payments')).accounts ?? []).filter((a) => a.type === order.payment_method)
      : [];
    return { ...rest, id, items, events, paymentMethodLabel: transfer ? TRANSFER_LABELS[order.payment_method as TransferType] : null, paymentAccounts };
  }

  async submitReceipt(storeId: string, token: string, file: { buffer: Buffer; mimetype: string; size: number } | undefined, reference: string | undefined) {
    if (!/^[a-f0-9]{48}$/.test(token)) throw new BadRequestException('Invalid order link');
    if (!file) throw new BadRequestException('Attach a screenshot or photo of your payment receipt.');
    const order = await this.db.one(`select * from orders where access_token = $1 and store_id = $2`, [token, storeId], 'Order');
    if (!TRANSFER_TYPES.includes(order.payment_method)) throw new BadRequestException('This order is not paid by transfer.');
    if (order.payment_status === 'paid' || order.status === 'cancelled') throw new ConflictException('This order no longer needs a receipt.');
    if (order.receipt_status === 'approved') throw new ConflictException('Your payment is already approved.');
    const stored = await this.storage.storeImage('payment-receipts', `stores/${storeId}/orders`, file);
    const previous = order.receipt_path as string | null;
    await this.db.transaction(async (tx) => {
      await tx.exec(
        `update orders set receipt_path = $2, receipt_reference = $3, receipt_status = 'submitted', receipt_note = null, receipt_uploaded_at = now() where id = $1`,
        [order.id, stored.storagePath, reference?.trim() || null],
      );
      await this.addEvent(tx, order.id, 'receipt_uploaded', `Payment receipt uploaded${reference?.trim() ? ` (reference ${reference.trim()})` : ''}. The store will check it soon.`);
      await this.notifications.notify({ storeId, audience: 'admin', type: 'payment_receipt', title: `Receipt uploaded for order #${order.number}`, body: `${TRANSFER_LABELS[order.payment_method as TransferType]} · check it and approve`, link: `orders/${order.id}` }, tx);
    });
    if (previous) await this.storage.removeImage('payment-receipts', previous).catch(() => undefined);
    return this.byAccessToken(storeId, token);
  }

  async receiptImage(storeId: string, orderId: string) {
    const order = await this.db.one(`select receipt_path from orders where id = $1 and store_id = $2`, [orderId, storeId], 'Order');
    if (!order.receipt_path) throw new NotFoundException('No receipt was uploaded.');
    return this.storage.read('payment-receipts', order.receipt_path);
  }

  async approveReceipt(storeId: string, orderId: string, actorId: string) {
    const order = await this.db.one(`select * from orders where id = $1 and store_id = $2`, [orderId, storeId], 'Order');
    if (order.receipt_status !== 'submitted') throw new ConflictException('There is no receipt waiting for approval.');
    await this.markPaid(orderId, { provider: order.payment_provider, reference: order.receipt_reference }, actorId);
    await this.db.exec(`update orders set receipt_status = 'approved' where id = $1`, [orderId]);
  }

  async rejectReceipt(storeId: string, orderId: string, actorId: string, note: string) {
    const order = await this.db.one(`select * from orders where id = $1 and store_id = $2`, [orderId, storeId], 'Order');
    if (order.receipt_status !== 'submitted') throw new ConflictException('There is no receipt waiting for approval.');
    await this.db.transaction(async (tx) => {
      const updated = await tx.one(`update orders set receipt_status = 'rejected', receipt_note = $2 where id = $1 returning *`, [orderId, note.trim()]);
      await this.addEvent(tx, orderId, 'receipt_rejected', `Payment receipt not accepted: ${note.trim()}`, actorId);
      const payload = await this.emailPayload(updated, tx);
      await this.email.enqueue('order_status', { email: updated.email }, {
        ...payload, statusLabel: 'waiting for payment', message: `We could not match your payment receipt. ${note.trim()} Please upload a new receipt from your order page.`,
      }, tx, storeId);
      await this.notifications.notify({ storeId, userId: updated.user_id, type: 'order', title: `Receipt for order #${updated.number} needs another look`, link: `/account/orders/${orderId}` }, tx);
    });
    await this.audit.log({ storeId, actorId, action: 'reject_receipt', entity: 'Order', entityId: orderId });
  }

  byAccessToken(storeId: string, token: string) {
    if (!/^[a-f0-9]{48}$/.test(token)) throw new BadRequestException('Invalid order link');
    return this.publicView('access_token = $1 and store_id = $2', [token, storeId]);
  }

  track(storeId: string, number: number, email: string) {
    return this.publicView('number = $1 and email = $2 and store_id = $3', [number, email.trim(), storeId]);
  }

  forCustomer(storeId: string, userId: string, orderId: string) {
    return this.publicView('id = $1 and user_id = $2 and store_id = $3', [orderId, userId, storeId]);
  }

  async customerOrders(storeId: string, userId: string, query: PageQueryDto) {
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select o.id, o.number, o.status, o.payment_status, o.fulfillment_status, o.total, o.currency, o.placed_at, o.access_token,
         (select count(*)::int from order_items where order_id = o.id) as item_count,
         (select coalesce(jsonb_agg(image_url) filter (where image_url is not null), '[]') from (select image_url from order_items where order_id = o.id limit 3) i) as images,
         count(*) over() as total_count
       from orders o where o.user_id = $1 and o.store_id = $4 order by o.placed_at desc limit $2 offset $3`,
      [userId, limit, offset, storeId],
    );
    return toPage(rows, query);
  }

  private filterQuery(storeId: string, filters: OrderFilters) {
    const qb = new QueryBuilder().where(`o.store_id = ?`, storeId);
    qb.whereIf(filters.status, `o.status = ?::order_status`);
    qb.whereIf(filters.paymentStatus, `o.payment_status = ?::payment_status`);
    if (filters.receipt === 'to_check') qb.where(`o.receipt_status = 'submitted' and o.payment_status <> 'paid' and o.status <> 'cancelled'`);
    qb.whereIf(filters.fulfillmentStatus, `o.fulfillment_status = ?::fulfillment_status`);
    qb.whereIf(filters.from, `o.placed_at >= ?::date`);
    qb.whereIf(filters.to, `o.placed_at < ?::date + 1`);
    qb.whereIf(filters.userId, `o.user_id = ?`);
    if (filters.q) {
      const term = filters.q.trim().replace(/^#/, '');
      qb.where(`(o.number::text = ? or o.email ilike ? or o.shipping_address->>'fullName' ilike ? or o.tracking_number = ?)`, term, `%${term}%`, `%${term}%`, term);
    }
    return qb;
  }

  async adminList(storeId: string, filters: OrderFilters) {
    const qb = this.filterQuery(storeId, filters);
    const { limit, offset } = pageWindow(filters);
    const rows = await this.db.many(
      `select o.id, o.number, o.email, o.status, o.payment_status, o.fulfillment_status, o.total, o.currency, o.placed_at, o.payment_provider, o.payment_method, o.receipt_status,
         o.shipping_address->>'fullName' as customer_name, o.shipping_address->>'country' as country,
         (select coalesce(sum(quantity), 0)::int from order_items where order_id = o.id) as item_count,
         count(*) over() as total_count
       from orders o ${qb.whereSql}
       order by ${orderBy(filters.sort, filters.direction, { number: 'o.number', total: 'o.total', placed: 'o.placed_at', status: 'o.status' }, 'o.placed_at desc')}
       limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows, filters);
  }

  async exportRows(storeId: string, filters: OrderFilters) {
    const qb = this.filterQuery(storeId, filters);
    return this.db.many(
      `select o.number, o.placed_at, o.email, o.shipping_address->>'fullName' as customer, o.status, o.payment_status, o.fulfillment_status,
         o.currency, o.subtotal, o.discount_total, o.shipping_total, o.tax_total, o.total, o.refunded_total, o.discount_code,
         o.shipping_method_name, o.shipping_address->>'country' as country, o.carrier, o.tracking_number, o.payment_provider
       from orders o ${qb.whereSql} order by o.placed_at desc limit 50000`,
      qb.params,
    );
  }

  async markPaid(orderId: string, payment: { provider: string; reference: string | null; raw?: Record<string, unknown> }, actorId: string | null = null) {
    const result = await this.db.transaction(async (tx) => {
      const order = await tx.one(`select * from orders where id = $1 for update`, [orderId], 'Order');
      if (order.payment_status === 'paid') return null;
      if (order.status === 'cancelled') {
        this.logger.warn(`Payment received for cancelled order ${order.number}; manual refund required`);
        await this.addEvent(tx, order.id, 'payment_after_cancel', 'Payment received after cancellation. Refund required.', actorId, false);
        await this.notifications.notify({ storeId: order.store_id, audience: 'admin', type: 'payment_attention', title: `Order #${order.number} paid after cancellation`, link: `orders/${order.id}` }, tx);
        return null;
      }
      const updatedPayments = await tx.exec(
        `update payments set status = 'paid', provider_reference = coalesce($3, provider_reference), raw = coalesce(raw, '{}'::jsonb) || coalesce($4::jsonb, '{}'::jsonb)
         where order_id = $1 and provider = $2 and status in ('pending', 'unpaid', 'failed')`,
        [order.id, payment.provider, payment.reference, payment.raw ? JSON.stringify(payment.raw) : null],
      );
      if (!updatedPayments) {
        await tx.exec(`insert into payments (order_id, provider, provider_reference, amount, currency, status, raw) values ($1, $2, $3, $4, $5, 'paid', $6)`, [
          order.id, payment.provider, payment.reference, order.total, order.currency, JSON.stringify(payment.raw ?? {}),
        ]);
      }
      const updated = await tx.one(
        `update orders set payment_status = 'paid', paid_at = now(), status = case when status = 'pending' then 'confirmed'::order_status else status end
         where id = $1 returning *`,
        [order.id],
      );
      await this.addEvent(tx, order.id, 'payment_received', 'Payment received.', actorId);
      const payload = await this.emailPayload(updated, tx);
      await this.email.enqueue('payment_confirmation', { email: updated.email }, payload, tx, updated.store_id);
      await this.notifications.notify({ storeId: updated.store_id, userId: updated.user_id, type: 'order', title: `Payment received for order #${updated.number}`, link: `/account/orders/${updated.id}` }, tx);
      await this.developers.emitOrder(tx, 'order.paid', updated.id);
      return updated;
    });
    if (result && actorId) await this.audit.log({ storeId: result.store_id, actorId, action: 'mark_paid', entity: 'Order', entityId: orderId });
    return result;
  }

  async markPaymentFailed(orderId: string, provider: string, reason: string) {
    return this.db.transaction(async (tx) => {
      const order = await tx.one(`select * from orders where id = $1 for update`, [orderId], 'Order');
      if (order.payment_status === 'paid' || order.status === 'cancelled') return null;
      await tx.exec(`update payments set status = 'failed', failure_reason = $3 where order_id = $1 and provider = $2 and status = 'pending'`, [order.id, provider, reason]);
      await this.restock(tx, order.id, 'payment_failed', null);
      const updated = await tx.one(
        `update orders set payment_status = 'failed', status = 'cancelled', cancelled_at = now() where id = $1 returning *`,
        [order.id],
      );
      await this.releaseDiscount(tx, updated);
      await this.addEvent(tx, order.id, 'payment_failed', `Payment was not completed: ${reason}.`);
      await this.email.enqueue('payment_failed', { email: updated.email }, await this.emailPayload(updated, tx), tx, updated.store_id);
      await this.developers.emitOrder(tx, 'order.cancelled', updated.id);
      return updated;
    });
  }

  async transition(orderId: string, next: OrderStatus, actorId: string, note?: string) {
    if (next === 'shipped') throw new BadRequestException('Use the fulfilment action to mark an order as shipped.');
    if (next === 'cancelled') return this.cancel(orderId, actorId, note);
    const updated = await this.db.transaction(async (tx) => {
      const order = await tx.one(`select * from orders where id = $1 for update`, [orderId], 'Order');
      this.assertTransition(order.status, next);
      const updated = await tx.one(
        `update orders set status = $2::order_status,
           delivered_at = case when $2 = 'delivered' then now() else delivered_at end,
           fulfillment_status = case when $2 = 'delivered' then 'delivered'::fulfillment_status when $2 = 'processing' and fulfillment_status = 'unfulfilled' then 'packed'::fulfillment_status else fulfillment_status end
         where id = $1 returning *`,
        [order.id, next],
      );
      await this.addEvent(tx, order.id, `status_${next}`, note?.trim() || STATUS_MESSAGES[next] || `Order ${next}.`, actorId);
      await this.statusEmail(tx, updated, next, note);
      return updated;
    });
    await this.audit.log({ storeId: updated.store_id, actorId, action: `status_${next}`, entity: 'Order', entityId: orderId, data: { note } });
    return updated;
  }

  async ship(orderId: string, shipment: { carrier: string; trackingNumber: string; trackingUrl?: string }, actorId: string | null) {
    const updated = await this.db.transaction(async (tx) => {
      const order = await tx.one(`select * from orders where id = $1 for update`, [orderId], 'Order');
      if (!['confirmed', 'processing', 'partially_refunded'].includes(order.status)) {
        throw new ConflictException(order.status === 'pending' ? 'Confirm the order before shipping it.' : `An order that is ${order.status} cannot be shipped.`);
      }
      const updated = await tx.one(
        `update orders set status = 'shipped', fulfillment_status = 'shipped', shipped_at = now(), carrier = $2, tracking_number = $3, tracking_url = $4
         where id = $1 returning *`,
        [order.id, shipment.carrier, shipment.trackingNumber, shipment.trackingUrl ?? null],
      );
      await this.addEvent(tx, order.id, 'shipped', `Shipped with ${shipment.carrier}. Tracking number ${shipment.trackingNumber}.`, actorId);
      const payload = await this.emailPayload(updated, tx);
      await this.email.enqueue('order_shipped', { email: updated.email }, {
        ...payload, carrier: shipment.carrier, trackingNumber: shipment.trackingNumber, trackingUrl: shipment.trackingUrl || payload.orderUrl,
      }, tx, updated.store_id);
      await this.notifications.notify({ storeId: updated.store_id, userId: updated.user_id, type: 'order', title: `Order #${updated.number} has shipped`, link: `/account/orders/${updated.id}` }, tx);
      await this.developers.emitOrder(tx, 'order.shipped', updated.id);
      return updated;
    });
    await this.audit.log({ storeId: updated.store_id, actorId, action: 'ship', entity: 'Order', entityId: orderId, data: shipment });
    return updated;
  }

  async cancel(orderId: string, actorId: string | null, reason?: string) {
    const updated = await this.db.transaction(async (tx) => {
      const order = await tx.one(`select * from orders where id = $1 for update`, [orderId], 'Order');
      this.assertTransition(order.status, 'cancelled');
      await this.restock(tx, order.id, 'order_cancelled', actorId);
      await tx.exec(`update payments set status = 'failed', failure_reason = 'Order cancelled' where order_id = $1 and status = 'pending'`, [order.id]);
      const updated = await tx.one(
        `update orders set status = 'cancelled', cancelled_at = now(),
           payment_status = case when payment_status in ('pending', 'unpaid') then 'unpaid'::payment_status else payment_status end
         where id = $1 returning *`,
        [order.id],
      );
      await this.releaseDiscount(tx, updated);
      await this.addEvent(tx, order.id, 'status_cancelled', reason?.trim() || STATUS_MESSAGES.cancelled, actorId);
      await this.statusEmail(tx, updated, 'cancelled', reason);
      if (updated.payment_status === 'paid') {
        await this.notifications.notify({ storeId: updated.store_id, audience: 'admin', type: 'refund_needed', title: `Refund needed for cancelled order #${updated.number}`, link: `orders/${updated.id}` }, tx);
      }
      await this.developers.emitOrder(tx, 'order.cancelled', updated.id);
      return updated;
    });
    if (actorId) await this.audit.log({ storeId: updated.store_id, actorId, action: 'cancel', entity: 'Order', entityId: orderId, data: { reason } });
    return updated;
  }

  async refund(orderId: string, input: { amount: number; reason?: string; restock?: boolean }, actorId: string) {
    const order = await this.db.one(`select * from orders where id = $1`, [orderId], 'Order');
    if (!['paid', 'partially_refunded'].includes(order.payment_status)) throw new ConflictException('Only paid orders can be refunded.');
    const refundable = Math.round((order.total - order.refunded_total) * 100) / 100;
    if (input.amount <= 0 || input.amount > refundable) throw new BadRequestException(`Refund amount must be between 0.01 and ${refundable.toFixed(2)}.`);

    const payment = await this.db.maybeOne(`select * from payments where order_id = $1 and status in ('paid', 'partially_refunded') order by created_at desc limit 1`, [order.id]);
    const gateway = this.gateways.find(order.payment_provider) ?? this.gateways.get('manual');
    const result = await gateway.refund({ reference: payment?.provider_reference ?? null, raw: payment?.raw ?? null, currency: order.currency }, input.amount);

    const updated = await this.db.transaction(async (tx) => {
      const locked = await tx.one(`select * from orders where id = $1 for update`, [order.id]);
      const refundedTotal = Math.round((locked.refunded_total + input.amount) * 100) / 100;
      const full = refundedTotal >= locked.total;
      await tx.exec(
        `insert into refunds (order_id, payment_id, amount, reason, status, provider_reference, restocked, actor_id) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [order.id, payment?.id ?? null, input.amount, input.reason ?? null, result.status, result.reference, Boolean(input.restock), actorId],
      );
      if (payment) await tx.exec(`update payments set status = $2 where id = $1`, [payment.id, full ? 'refunded' : 'partially_refunded']);
      if (input.restock && !['cancelled', 'refunded'].includes(locked.status)) await this.restock(tx, order.id, 'refund', actorId);
      const updated = await tx.one(
        `update orders set refunded_total = $2, payment_status = $3::payment_status,
           status = case when $4 then 'refunded'::order_status else status end
         where id = $1 returning *`,
        [order.id, refundedTotal, full ? 'refunded' : 'partially_refunded', full],
      );
      const amount = await this.money(order.store_id, input.amount, order.currency);
      await this.addEvent(tx, order.id, 'refund', `Refund of ${amount} issued${input.reason ? `: ${input.reason}` : ''}.`, actorId);
      await this.email.enqueue('refund_issued', { email: updated.email }, { ...(await this.emailPayload(updated, tx)), amount }, tx, updated.store_id);
      return updated;
    });
    await this.audit.log({ storeId: updated.store_id, actorId, action: 'refund', entity: 'Order', entityId: orderId, data: input });
    return updated;
  }

  async addNote(storeId: string, orderId: string, message: string, actorId: string, visible: boolean) {
    await this.assertInStore(storeId, orderId);
    await this.addEvent(this.db, orderId, 'note', message, actorId, visible);
    return this.detail(storeId, orderId);
  }

  async expireStalePayments(maxAgeMinutes = 90) {
    const stale = await this.db.many<{ id: string; payment_provider: string }>(
      `select o.id, o.payment_provider from orders o
       where o.status = 'pending' and o.payment_status = 'pending' and o.payment_provider <> 'manual'
         and o.placed_at < now() - ($1 || ' minutes')::interval
       limit 50`,
      [String(maxAgeMinutes)],
    );
    for (const order of stale) await this.markPaymentFailed(order.id, order.payment_provider, 'Payment not completed in time');
    return stale.length;
  }

  private assertTransition(current: OrderStatus, next: OrderStatus) {
    if (!STATUS_FLOW[current]?.includes(next)) throw new ConflictException(`An order that is ${current.replace('_', ' ')} cannot be moved to ${next}.`);
  }

  private async restock(tx: Tx, orderId: string, reason: string, actorId: string | null) {
    const order = await tx.one(`select number, fulfillment_status from orders where id = $1`, [orderId]);
    if (['shipped', 'delivered'].includes(order.fulfillment_status) && reason !== 'refund') return;
    const items = await tx.many(`select variant_id, product_id, quantity from order_items where order_id = $1 and variant_id is not null`, [orderId]);
    for (const item of items) {
      await this.inventory.adjust({ variantId: item.variant_id, delta: item.quantity, reason, reference: `order:${order.number}`, actorId }, tx);
      await tx.exec(`update products set sales_count = greatest(sales_count - $2, 0) where id = $1`, [item.product_id, item.quantity]);
    }
  }

  private async releaseDiscount(tx: Tx, order: Record<string, any>) {
    if (order.discount_id) await tx.exec(`update discounts set usage_count = greatest(usage_count - 1, 0) where id = $1`, [order.discount_id]);
  }

  private async statusEmail(tx: Tx, order: Record<string, any>, status: string, note?: string) {
    const payload = await this.emailPayload(order, tx);
    await this.email.enqueue('order_status', { email: order.email }, {
      ...payload, statusLabel: STATUS_LABELS[status] ?? status, message: note?.trim() || STATUS_MESSAGES[status] || '',
    }, tx, order.store_id);
    await this.notifications.notify({ storeId: order.store_id, userId: order.user_id, type: 'order', title: `Order #${order.number} is ${STATUS_LABELS[status] ?? status}`, link: `/account/orders/${order.id}` }, tx);
  }
}
