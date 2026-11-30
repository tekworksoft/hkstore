import { BadRequestException, Injectable } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';
import { ManualGateway } from './manual.gateway';
import { PaymentGateway } from './payment-gateway';
import { StripeGateway } from './stripe.gateway';

@Injectable()
export class GatewayRegistry {
  private readonly gateways: Map<string, PaymentGateway>;

  constructor(config: AppConfig, manual: ManualGateway, stripe: StripeGateway) {
    const available: PaymentGateway[] = [manual, stripe];
    this.gateways = new Map(available.filter((g) => config.paymentProviders.includes(g.id)).map((g) => [g.id, g]));
  }

  get(id: string) {
    const gateway = this.gateways.get(id);
    if (!gateway) throw new BadRequestException('This payment method is not available.');
    return gateway;
  }

  find(id: string) {
    return this.gateways.get(id) ?? null;
  }

  options() {
    return [...this.gateways.values()].map((g) => ({ id: g.id, label: g.label, redirects: g.redirects }));
  }
}
