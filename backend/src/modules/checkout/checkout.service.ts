import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { AuthUser } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
import { AppConfig } from '../../config/app-config';
import { StoreContext } from '../../common/store/store-context';
import { CartIdentity, CartService } from '../cart/cart.service';
import { SettingsService } from '../content/settings.service';
import { EmailService } from '../email/email.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OrdersService } from '../orders/orders.service';
import { GatewayRegistry } from '../payments/gateway.registry';
import { PricingService } from '../pricing/pricing.service';
import { DevelopersService } from '../developers/developers.service';
import { PlaceOrderDto, QuoteDto } from './checkout.dto';
import { paymentMethodsFor, StorePaymentSettings } from '../orders/store-payments';

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly carts: CartService,
    private readonly pricing: PricingService,
    private readonly orders: OrdersService,
    private readonly inventory: InventoryService,
    private readonly gateways: GatewayRegistry,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
    private readonly config: AppConfig,
    private readonly developers: DevelopersService,
  ) {}

  async options(store: StoreContext) {
    const methods = await this.db.many(
      `select id, name, description, rate, free_over, min_days, max_days, countries from shipping_methods where is_active and store_id = $1 order by sort_order, rate`,
      [store.id],
    );
    const checkout = await this.settings.get<{ guestCheckout?: boolean }>(store.id, 'checkout');
    const payments = await this.settings.get<StorePaymentSettings>(store.id, 'payments');
    const manual = this.gateways.options().find((g) => g.id === 'manual');
    return {
      shippingMethods: methods,
      paymentProviders: this.gateways.options(),
      paymentMethods: manual ? paymentMethodsFor(payments, manual.label) : [],
      guestCheckout: checkout.guestCheckout !== false,
      currency: store.currency,
    };
  }

  quote(identity: CartIdentity, dto: QuoteDto) {
    return this.carts.view(identity, dto);
  }

  async placeOrder(identity: CartIdentity, dto: PlaceOrderDto) {
    const checkoutSettings = await this.settings.get<{ guestCheckout?: boolean }>(identity.store.id, 'checkout');
    if (!identity.user && checkoutSettings.guestCheckout === false) throw new ForbiddenException('Please sign in to check out.');
    const gateway = this.gateways.get(dto.paymentProvider);
    let paymentMethod: string | null = null;
    if (gateway.id === 'manual') {
      const methods = paymentMethodsFor(await this.settings.get<StorePaymentSettings>(identity.store.id, 'payments'), gateway.label);
      paymentMethod = dto.paymentMethod ?? methods[0]!.id;
      if (!methods.some((m) => m.id === paymentMethod)) throw new BadRequestException('This store does not accept that payment method.');
    }
    const cart = await this.carts.find(identity);
    if (!cart) throw new BadRequestException('Your cart is empty.');
    const email = identity.user?.email ?? dto.email.toLowerCase();

    const order = await this.db.transaction(async (tx) => {
      await tx.exec(`select id from carts where id = $1 for update`, [cart.id]);
      const items = await tx.many<{ variant_id: string; quantity: number }>(`select variant_id, quantity from cart_items where cart_id = $1`, [cart.id]);
      if (!items.length) throw new BadRequestException('Your cart is empty.');

      const quote = await this.pricing.quote(
        {
          storeId: identity.store.id,
          lines: items.map((i) => ({ variantId: i.variant_id, quantity: i.quantity })),
          discountCode: cart.discount_code,
          shippingMethodId: dto.shippingMethodId,
          country: dto.shippingAddress.country,
          region: dto.shippingAddress.region,
          userId: identity.user?.id,
          email,
          lock: true,
        },
        identity.store.currency,
        tx,
      );
      if (quote.issues.length || quote.lines.length !== items.length) {
        throw new ConflictException({ message: 'Some items in your cart are no longer available in the requested quantity.', details: quote.issues });
      }
      if (!quote.shippingMethod) throw new BadRequestException('The selected shipping method is not available for this address.');
      if (cart.discount_code && !quote.discount?.valid) throw new ConflictException(quote.discount?.message ?? 'Your discount code is no longer valid.');
      if (dto.expectedTotal !== undefined && Math.abs(dto.expectedTotal - quote.total) > 0.009) {
        throw new ConflictException({ message: 'Your order total has changed. Please review it before placing your order.', details: { total: quote.total } });
      }

      if (quote.discount?.id) {
        const claimed = await tx.exec(
          `update discounts set usage_count = usage_count + 1 where id = $1 and (usage_limit is null or usage_count < usage_limit)`,
          [quote.discount.id],
        );
        if (!claimed) throw new ConflictException('This discount code has reached its usage limit.');
      }

      const order = await tx.one(
        `insert into orders (store_id, user_id, email, currency, subtotal, discount_total, shipping_total, tax_total, total, discount_id, discount_code,
           shipping_method_id, shipping_method_name, shipping_address, billing_address, payment_provider, payment_status, notes, payment_method)
         values ($17, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'pending', $16, $18) returning *`,
        [
          identity.user?.id ?? null, email, quote.currency, quote.subtotal, quote.discountTotal, quote.shippingTotal, quote.taxTotal, quote.total,
          quote.discount?.id ?? null, quote.discount?.valid ? quote.discount.code : null, quote.shippingMethod.id, quote.shippingMethod.name,
          JSON.stringify(dto.shippingAddress), JSON.stringify(dto.billingAddress ?? dto.shippingAddress), gateway.id, dto.notes ?? null,
          identity.store.id, paymentMethod,
        ],
      );

      for (const line of quote.lines) {
        await tx.exec(
          `insert into order_items (order_id, product_id, variant_id, title, variant_title, sku, image_url, unit_price, quantity, total)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [order.id, line.productId, line.variantId, line.title, line.variantTitle, line.sku, line.image, line.unitPrice, line.quantity, line.lineTotal],
        );
        await this.inventory.adjust({ variantId: line.variantId, delta: -line.quantity, reason: 'order_placed', reference: `order:${order.number}` }, tx);
        await tx.exec(`update products set sales_count = sales_count + $2 where id = $1`, [line.productId, line.quantity]);
      }

      await tx.exec(`insert into payments (order_id, provider, amount, currency, status) values ($1, $2, $3, $4, 'pending')`, [order.id, gateway.id, order.total, order.currency]);
      await this.orders.addEvent(tx, order.id, 'placed', 'Order placed.');
      await tx.exec(`delete from cart_items where cart_id = $1`, [cart.id]);
      await tx.exec(`update carts set discount_code = null where id = $1`, [cart.id]);

      if (identity.user && dto.saveAddress) {
        const a = dto.shippingAddress;
        await tx.exec(
          `insert into addresses (user_id, full_name, line1, line2, city, region, postal_code, country, phone, is_default)
           select $1, $2, $3, $4, $5, $6, $7, $8, $9, not exists (select 1 from addresses where user_id = $1)
           where not exists (select 1 from addresses where user_id = $1 and line1 = $3 and city = $5 and country = $8)`,
          [identity.user.id, a.fullName, a.line1, a.line2 ?? null, a.city, a.region ?? null, a.postalCode ?? null, a.country, a.phone ?? null],
        );
      }

      const payload = await this.orders.emailPayload(order, tx);
      const storeId = identity.store.id;
      await this.email.enqueue('order_confirmation', { email, name: dto.shippingAddress.fullName }, payload, tx, storeId);
      await this.email.notifyStoreAdmins(storeId, 'admin_new_order', payload, tx);
      await this.notifications.notify({ storeId, audience: 'admin', type: 'new_order', title: `New order #${order.number}`, body: `${email} · ${payload.total}`, link: `orders/${order.id}` }, tx);
      await this.notifications.notify({ storeId, userId: identity.user?.id, type: 'order', title: `Order #${order.number} received`, link: `/account/orders/${order.id}` }, tx);
      await this.developers.emitOrder(tx, 'order.created', order.id);
      return order;
    });

    return this.startPayment(order);
  }

  async retryPayment(store: StoreContext, accessToken: string) {
    const order = await this.db.one(`select * from orders where access_token = $1 and store_id = $2`, [accessToken, store.id], 'Order');
    if (order.status !== 'pending' || order.payment_status !== 'pending') throw new ConflictException('This order no longer needs payment.');
    return this.startPayment(order);
  }

  private async startPayment(order: Record<string, any>) {
    const gateway = this.gateways.get(order.payment_provider);
    const site = await this.orders.storeUrl(order.store_id);
    try {
      const session = await gateway.createSession(
        { id: order.id, number: order.number, email: order.email, total: order.total, currency: order.currency, accessToken: order.access_token },
        { success: `${site}/checkout/complete?order=${order.access_token}`, cancel: `${site}/checkout/complete?order=${order.access_token}&cancelled=1` },
      );
      if (session.reference || session.raw) {
        await this.db.exec(
          `update payments set provider_reference = coalesce($3, provider_reference), raw = coalesce(raw, '{}'::jsonb) || $4::jsonb
           where order_id = $1 and provider = $2 and status = 'pending'`,
          [order.id, gateway.id, session.reference, JSON.stringify(session.raw ?? {})],
        );
      }
      return {
        order: { id: order.id, number: order.number, accessToken: order.access_token, total: order.total, currency: order.currency },
        payment: { provider: gateway.id, status: session.status, redirectUrl: session.redirectUrl },
      };
    } catch (error) {
      this.logger.error(`Payment session failed for order ${order.number}: ${(error as Error).message}`);
      await this.orders.markPaymentFailed(order.id, gateway.id, 'Payment could not be started');
      throw error;
    }
  }
}
