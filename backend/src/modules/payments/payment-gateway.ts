export interface PaymentOrder {
  id: string;
  number: number;
  email: string;
  total: number;
  currency: string;
  accessToken: string;
}

export interface PaymentSession {
  status: 'pending' | 'paid';
  reference: string | null;
  redirectUrl: string | null;
  raw?: Record<string, unknown>;
}

export type WebhookOutcome =
  | { kind: 'paid'; eventId: string; type: string; orderId: string; reference: string; raw: Record<string, unknown> }
  | { kind: 'failed'; eventId: string; type: string; orderId: string; reference: string; reason: string; raw: Record<string, unknown> }
  | { kind: 'ignored'; eventId: string; type: string };

export interface RefundResult {
  reference: string | null;
  status: 'succeeded' | 'pending';
}

export interface PaymentGateway {
  readonly id: string;
  readonly label: string;
  readonly redirects: boolean;
  createSession(order: PaymentOrder, urls: { success: string; cancel: string }): Promise<PaymentSession>;
  refund(payment: { reference: string | null; raw: Record<string, any> | null; currency: string }, amount: number): Promise<RefundResult>;
  parseWebhook?(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): WebhookOutcome;
}

export const PAYMENT_GATEWAYS = Symbol('PAYMENT_GATEWAYS');
