import { Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, OptionalAuth, Public } from '../../common/auth/auth.decorators';
import { CurrentStore, RequiresOpenStore, StoreContext } from '../../common/store/store-context';
import { CART_TOKEN_HEADER } from '../cart/cart.controller';
import { PlaceOrderDto, QuoteDto } from './checkout.dto';
import { CheckoutService } from './checkout.service';

@ApiTags('checkout')
@OptionalAuth()
@RequiresOpenStore()
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Get('options')
  @Public()
  options(@CurrentStore() store: StoreContext) {
    return this.checkout.options(store);
  }

  @Post('quote')
  quote(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser | undefined, @Headers(CART_TOKEN_HEADER) token: string | undefined, @Body() dto: QuoteDto) {
    return this.checkout.quote({ store, user, token }, dto);
  }

  @Post('orders')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  place(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser | undefined, @Headers(CART_TOKEN_HEADER) token: string | undefined, @Body() dto: PlaceOrderDto) {
    return this.checkout.placeOrder({ store, user, token }, dto);
  }

  @Post('orders/:token/retry-payment')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  retry(@CurrentStore() store: StoreContext, @Param('token') token: string) {
    return this.checkout.retryPayment(store, token);
  }
}
