import { Module } from '@nestjs/common';
import { AccountController } from './account.controller';
import { AdminCustomersController } from './admin-customers.controller';
import { CustomersService } from './customers.service';
import { TeamController } from './team.controller';

@Module({ controllers: [AccountController, AdminCustomersController, TeamController], providers: [CustomersService] })
export class CustomersModule {}
