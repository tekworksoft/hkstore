import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags, PartialType } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../../common/auth/auth.decorators';
import { PageQueryDto } from '../../common/http/pagination';
import { CurrentStore, OptionalStore, StoreContext } from '../../common/store/store-context';
import { AddressDto } from '../checkout/checkout.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { CustomersService } from './customers.service';

class UpdateProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 120) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[+\d\s().-]{6,24}$/) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() marketingOptIn?: boolean;
}

class SavedAddressDto extends AddressDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) label?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDefault?: boolean;
}

class UpdateSavedAddressDto extends PartialType(SavedAddressDto) {}

class MarkReadDto {
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsUUID('all', { each: true }) ids?: string[];
}

@ApiTags('account')
@ApiBearerAuth()
@Controller('account')
export class AccountController {
  constructor(
    private readonly customers: CustomersService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser, @OptionalStore() store?: StoreContext) {
    return this.customers.me(user, store);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto, @OptionalStore() store?: StoreContext) {
    return this.customers.updateProfile(user, dto, store);
  }

  @Get('addresses')
  addresses(@CurrentUser() user: AuthUser) {
    return this.customers.addresses(user.id);
  }

  @Post('addresses')
  createAddress(@CurrentUser() user: AuthUser, @Body() dto: SavedAddressDto) {
    return this.customers.saveAddress(user.id, null, dto);
  }

  @Patch('addresses/:id')
  updateAddress(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSavedAddressDto) {
    return this.customers.saveAddress(user.id, id, dto);
  }

  @Delete('addresses/:id')
  @HttpCode(204)
  async deleteAddress(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.customers.deleteAddress(user.id, id);
  }

  @Get('wishlist')
  wishlist(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser) {
    return this.customers.wishlist(store.id, user.id);
  }

  @Put('wishlist/:productId')
  addWishlist(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Param('productId', ParseUUIDPipe) productId: string) {
    return this.customers.toggleWishlist(store.id, user.id, productId, true);
  }

  @Delete('wishlist/:productId')
  removeWishlist(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Param('productId', ParseUUIDPipe) productId: string) {
    return this.customers.toggleWishlist(store.id, user.id, productId, false);
  }

  @Get('notifications')
  notificationsList(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Query() query: PageQueryDto) {
    return this.notifications.list('customer', store.id, user.id, query);
  }

  @Post('notifications/read')
  @HttpCode(204)
  async markRead(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Body() dto: MarkReadDto) {
    await this.notifications.markRead('customer', store.id, user.id, dto.ids);
  }
}
