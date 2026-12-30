import { CartRemindersService } from './cart-reminders.service';
import { Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';
import { PricingService } from '../pricing/pricing.service';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';

@Module({ controllers: [CartController], providers: [CartService, PricingService, CartRemindersService], exports: [CartService, PricingService, CartRemindersService] })
export class CartModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('CartReminders');
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly reminders: CartRemindersService,
    private readonly config: AppConfig,
  ) {}

  onModuleInit() {
    if (this.config.env.NODE_ENV === 'test' || this.config.env.SERVERLESS) return;
    this.timer = setInterval(() => {
      this.reminders.sweep().catch((e: Error) => this.logger.warn(`Cart reminder run failed: ${e.message}`));
    }, 30 * 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
