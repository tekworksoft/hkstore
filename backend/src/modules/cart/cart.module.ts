import { Module } from '@nestjs/common';
import { PricingService } from '../pricing/pricing.service';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';

@Module({ controllers: [CartController], providers: [CartService, PricingService], exports: [CartService, PricingService] })
export class CartModule {}
