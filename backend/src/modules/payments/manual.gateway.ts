import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';
import { PaymentGateway, PaymentSession, RefundResult } from './payment-gateway';

@Injectable()
export class ManualGateway implements PaymentGateway {
  readonly id = 'manual';
  readonly redirects = false;

  constructor(private readonly config: AppConfig) {}

  get label() {
    return this.config.env.PAYMENT_MANUAL_LABEL;
  }

  async createSession(): Promise<PaymentSession> {
    return { status: 'pending', reference: null, redirectUrl: null };
  }

  async refund(): Promise<RefundResult> {
    return { reference: null, status: 'succeeded' };
  }
}
