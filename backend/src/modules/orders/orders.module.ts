import { Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';
import { CartModule } from '../cart/cart.module';
import { CheckoutController } from '../checkout/checkout.controller';
import { CheckoutService } from '../checkout/checkout.service';
import { GatewayRegistry } from '../payments/gateway.registry';
import { ManualGateway } from '../payments/manual.gateway';
import { StripeGateway } from '../payments/stripe.gateway';
import { WebhooksController } from '../payments/webhooks.controller';
import { AccountOrdersController, AdminOrdersController, PublicOrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [CartModule],
  controllers: [PublicOrdersController, AccountOrdersController, AdminOrdersController, CheckoutController, WebhooksController],
  providers: [OrdersService, CheckoutService, GatewayRegistry, ManualGateway, StripeGateway],
  exports: [OrdersService, GatewayRegistry],
})
export class OrdersModule implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private readonly logger = new Logger(OrdersModule.name);

  constructor(
    private readonly orders: OrdersService,
    private readonly config: AppConfig,
  ) {}

  onModuleInit() {
    if (this.config.env.NODE_ENV === 'test' || this.config.env.SERVERLESS) return;
    this.timer = setInterval(() => {
      this.orders.expireStalePayments().catch((e: Error) => this.logger.warn(`Stale payment sweep failed: ${e.message}`));
    }, 10 * 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
