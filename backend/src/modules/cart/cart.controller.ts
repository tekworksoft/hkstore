import { Body, Controller, Delete, Get, Headers, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiHeader, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, OptionalAuth } from '../../common/auth/auth.decorators';
import { CartService } from './cart.service';

class AddItemDto {
  @ApiProperty() @IsUUID() variantId: string;
  @ApiProperty({ minimum: 1, maximum: 99 }) @IsInt() @Min(1) @Max(99) quantity: number;
}

class SetQuantityDto {
  @ApiProperty({ minimum: 0, maximum: 99 }) @IsInt() @Min(0) @Max(99) quantity: number;
}

class DiscountCodeDto {
  @ApiProperty() @IsString() @Matches(/^[A-Za-z0-9_-]{3,32}$/) code: string;
}

class CartQuoteQuery {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 2) country?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() region?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() shippingMethodId?: string;
}

export const CART_TOKEN_HEADER = 'x-cart-token';

@ApiTags('cart')
@ApiHeader({ name: CART_TOKEN_HEADER, required: false })
@OptionalAuth()
@Controller('cart')
export class CartController {
  constructor(private readonly carts: CartService) {}

  @Get()
  view(@CurrentUser() user: AuthUser | undefined, @Headers(CART_TOKEN_HEADER) token: string | undefined, @Query() query: CartQuoteQuery) {
    return this.carts.view({ user, token }, query);
  }

  @Post('items')
  add(@CurrentUser() user: AuthUser | undefined, @Headers(CART_TOKEN_HEADER) token: string | undefined, @Body() dto: AddItemDto) {
    return this.carts.addItem({ user, token }, dto.variantId, dto.quantity);
  }

  @Patch('items/:variantId')
  update(
    @CurrentUser() user: AuthUser | undefined,
    @Headers(CART_TOKEN_HEADER) token: string | undefined,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: SetQuantityDto,
  ) {
    return this.carts.setQuantity({ user, token }, variantId, dto.quantity);
  }

  @Delete('items/:variantId')
  remove(@CurrentUser() user: AuthUser | undefined, @Headers(CART_TOKEN_HEADER) token: string | undefined, @Param('variantId', ParseUUIDPipe) variantId: string) {
    return this.carts.setQuantity({ user, token }, variantId, 0);
  }

  @Put('discount')
  applyDiscount(@CurrentUser() user: AuthUser | undefined, @Headers(CART_TOKEN_HEADER) token: string | undefined, @Body() dto: DiscountCodeDto) {
    return this.carts.applyDiscount({ user, token }, dto.code);
  }

  @Delete('discount')
  removeDiscount(@CurrentUser() user: AuthUser | undefined, @Headers(CART_TOKEN_HEADER) token: string | undefined) {
    return this.carts.applyDiscount({ user, token }, null);
  }

  @Post('merge')
  merge(@CurrentUser() user: AuthUser | undefined, @Headers(CART_TOKEN_HEADER) token: string | undefined) {
    if (!user) return this.carts.view({ token });
    return this.carts.merge(user, token ?? null);
  }
}
