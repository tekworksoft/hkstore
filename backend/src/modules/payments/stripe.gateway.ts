import { BadGatewayException, BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { toCents } from '../../common/utils/money';
import { AppConfig } from '../../config/app-config';
import { PaymentGateway, PaymentOrder, PaymentSession, RefundResult, WebhookOutcome } from './payment-gateway';

const API = 'https://api.stripe.com/v1';
const TOLERANCE_SECONDS = 300;
const ZERO_DECIMAL = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);

export function verifyStripeSignature(payload: Buffer, header: string | undefined, secret: string, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!header) return false;
  const parts = header.split(',').map((p) => p.split('=') as [string, string]);
  const timestamp = Number(parts.find(([k]) => k === 't')?.[1]);
  const signatures = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!timestamp || !signatures.length || Math.abs(nowSeconds - timestamp) > TOLERANCE_SECONDS) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(payload).digest();
  return signatures.some((sig) => {
    const given = Buffer.from(sig, 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

@Injectable()
export class StripeGateway implements PaymentGateway {
  readonly id = 'stripe';
  readonly label = 'Card, wallet and local payment methods';
  readonly redirects = true;
  private readonly logger = new Logger(StripeGateway.name);

  constructor(private readonly config: AppConfig) {}

  private amount(value: number, currency: string) {
    return ZERO_DECIMAL.has(currency.toUpperCase()) ? Math.round(value) : toCents(value);
  }

  private async call(path: string, params: Record<string, string>, idempotencyKey?: string) {
    const key = this.config.env.STRIPE_SECRET_KEY;
    if (!key) throw new BadGatewayException('Card payments are not configured.');
    const response = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${key}`,
        'content-type': 'application/x-www-form-urlencoded',
        ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
      },
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json()) as Record<string, any>;
    if (!response.ok) {
      this.logger.error(`Stripe ${path} failed: ${body?.error?.message ?? response.status}`);
      throw new BadGatewayException('The payment provider could not process this request. Please try again.');
    }
    return body;
  }

  async createSession(order: PaymentOrder, urls: { success: string; cancel: string }): Promise<PaymentSession> {
    const currency = order.currency.toLowerCase();
    const session = await this.call(
      '/checkout/sessions',
      {
        mode: 'payment',
        success_url: urls.success,
        cancel_url: urls.cancel,
        customer_email: order.email,
        client_reference_id: order.id,
        'metadata[order_id]': order.id,
        'payment_intent_data[metadata][order_id]': order.id,
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': currency,
        'line_items[0][price_data][unit_amount]': String(this.amount(order.total, currency)),
        'line_items[0][price_data][product_data][name]': `Order #${order.number}`,
        expires_at: String(Math.floor(Date.now() / 1000) + 60 * 60),
      },
      `order-${order.id}-${Date.now()}`,
    );
    return { status: 'pending', reference: session.id, redirectUrl: session.url, raw: { session_id: session.id } };
  }

  async refund(payment: { reference: string | null; raw: Record<string, any> | null; currency: string }, amount: number): Promise<RefundResult> {
    const intent = payment.raw?.payment_intent;
    if (!intent) throw new BadRequestException('This payment has no captured charge to refund.');
    const refund = await this.call('/refunds', { payment_intent: intent, amount: String(this.amount(amount, payment.currency)) });
    return { reference: refund.id, status: refund.status === 'succeeded' ? 'succeeded' : 'pending' };
  }

  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): WebhookOutcome {
    const secret = this.config.env.STRIPE_WEBHOOK_SECRET;
    const signature = headers['stripe-signature'];
    if (!secret || !verifyStripeSignature(rawBody, Array.isArray(signature) ? signature[0] : signature, secret)) {
      throw new BadRequestException('Invalid webhook signature');
    }
    const event = JSON.parse(rawBody.toString('utf8'));
    const object = event.data?.object ?? {};
    const orderId: string | undefined = object.metadata?.order_id ?? object.client_reference_id;
    const base = { eventId: event.id as string, type: event.type as string };
    if (!orderId) return { kind: 'ignored', ...base };
    const raw = { session_id: object.id, payment_intent: object.payment_intent, payment_status: object.payment_status };

    switch (event.type) {
      case 'checkout.session.completed':
        return object.payment_status === 'paid' ? { kind: 'paid', ...base, orderId, reference: object.id, raw } : { kind: 'ignored', ...base };
      case 'checkout.session.async_payment_succeeded':
        return { kind: 'paid', ...base, orderId, reference: object.id, raw };
      case 'checkout.session.async_payment_failed':
        return { kind: 'failed', ...base, orderId, reference: object.id, reason: 'Payment was declined', raw };
      case 'checkout.session.expired':
        return { kind: 'failed', ...base, orderId, reference: object.id, reason: 'Checkout session expired', raw };
      default:
        return { kind: 'ignored', ...base };
    }
  }
}
