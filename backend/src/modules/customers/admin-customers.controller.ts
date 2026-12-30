import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, Length, ValidateIf } from 'class-validator';
import { Request } from 'express';
import { AuthUser, CurrentUser, StaffOnly, InArea } from '../../common/auth/auth.decorators';
import { PageQueryDto } from '../../common/http/pagination';
import { clientIp } from '../../common/http/request-context';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { CustomersService } from './customers.service';

class CustomerQuery extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['active', 'suspended']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() groupId?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['customer', 'staff', 'admin']) role?: string;
}

class UpdateCustomerDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['active', 'suspended']) status?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() groupId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsIn(['customer', 'staff', 'admin']) role?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 120) fullName?: string;
}

@ApiTags('admin:customers')
@ApiBearerAuth()
@StaffOnly()
@InArea('customers')
@Controller('admin/customers')
export class AdminCustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  list(@CurrentStore() store: StoreContext, @Query() query: CustomerQuery) {
    return this.customers.adminList(store, query);
  }

  @Get(':id')
  get(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.customers.adminDetail(store, id);
  }

  @Patch(':id')
  update(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomerDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.customers.adminUpdate(store, id, dto, user, clientIp(req));
  }
}
