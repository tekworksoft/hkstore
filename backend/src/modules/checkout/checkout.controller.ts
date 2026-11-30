import { Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, OptionalAuth, Public } from '../../common/auth/auth.decorators';
import { CART_TOKEN_HEADER } from '../cart/cart.controller';
import { PlaceOrderDto, QuoteDto } from './checkout.dto';
import { CheckoutService } from './checkout.service';

@ApiTags('checkout')
@OptionalAuth()
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Get('options')
  @Public()
  options() {
    return this.checkout.options();
  }

  @Post('quote')
  quote(@CurrentUser() user: AuthUser | undefined, @Headers(CART_TOKEN_HEADER) token: string | undefined, @Body() dto: QuoteDto) {
    return this.checkout.quote({ user, token }, dto);
  }

  @Post('orders')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  place(@CurrentUser() user: AuthUser | undefined, @Headers(CART_TOKEN_HEADER) token: string | undefined, @Body() dto: PlaceOrderDto) {
    return this.checkout.placeOrder({ user, token }, dto);
  }

  @Post('orders/:token/retry-payment')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  retry(@Param('token') token: string) {
    return this.checkout.retryPayment(token);
  }
}
