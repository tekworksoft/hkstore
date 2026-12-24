import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsIn } from 'class-validator';
import { Request } from 'express';
import { AdminOnly, AuthUser, CurrentUser, StaffOnly } from '../../common/auth/auth.decorators';
import { clientIp } from '../../common/http/request-context';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { CustomersService } from './customers.service';

class AddMemberDto {
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty({ enum: ['admin', 'staff'] }) @IsIn(['admin', 'staff']) role: 'admin' | 'staff';
}

class MemberRoleDto {
  @ApiProperty({ enum: ['admin', 'staff'] }) @IsIn(['admin', 'staff']) role: 'admin' | 'staff';
}

@ApiTags('admin:team')
@ApiBearerAuth()
@StaffOnly()
@Controller('admin/team')
export class TeamController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  list(@CurrentStore() store: StoreContext) {
    return this.customers.team(store);
  }

  @Post()
  @AdminOnly()
  add(@CurrentStore() store: StoreContext, @Body() dto: AddMemberDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.customers.addMember(store, dto, user, clientIp(req));
  }

  @Patch(':userId')
  @AdminOnly()
  role(@CurrentStore() store: StoreContext, @Param('userId', ParseUUIDPipe) userId: string, @Body() dto: MemberRoleDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.customers.updateMember(store, userId, dto.role, user, clientIp(req));
  }

  @Delete(':userId')
  @AdminOnly()
  remove(@CurrentStore() store: StoreContext, @Param('userId', ParseUUIDPipe) userId: string, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.customers.removeMember(store, userId, user, clientIp(req));
  }
}
