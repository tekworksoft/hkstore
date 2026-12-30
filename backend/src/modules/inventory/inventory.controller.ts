import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, StaffOnly, InArea } from '../../common/auth/auth.decorators';
import { PageQueryDto } from '../../common/http/pagination';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { InventoryService } from './inventory.service';

class InventoryQuery extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() lowStock?: boolean;
}

class AdjustStockDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(-100000) @Max(100000) delta?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(1000000) set?: number;
  @ApiProperty() @IsString() @Length(2, 120) reason: string;
}

@ApiTags('admin:inventory')
@ApiBearerAuth()
@StaffOnly()
@InArea('products')
@Controller('admin/inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  list(@CurrentStore() store: StoreContext, @Query() query: InventoryQuery) {
    return this.inventory.list(store.id, query);
  }

  @Get('stats')
  stats(@CurrentStore() store: StoreContext) {
    return this.inventory.stats(store.id);
  }

  @Get(':variantId/movements')
  movements(@CurrentStore() store: StoreContext, @Param('variantId', ParseUUIDPipe) id: string, @Query() query: PageQueryDto) {
    return this.inventory.movements(store.id, id, query);
  }

  @Post(':variantId/adjust')
  adjust(@CurrentStore() store: StoreContext, @Param('variantId', ParseUUIDPipe) id: string, @Body() dto: AdjustStockDto, @CurrentUser() user: AuthUser) {
    if (dto.set !== undefined) return this.inventory.set(store.id, id, dto.set, dto.reason, user.id);
    return this.inventory.adjustOne(store.id, { variantId: id, delta: dto.delta ?? 0, reason: dto.reason, actorId: user.id });
  }
}
