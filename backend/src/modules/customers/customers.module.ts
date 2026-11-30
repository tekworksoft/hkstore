import { Module } from '@nestjs/common';
import { AccountController } from './account.controller';
import { AdminCustomersController } from './admin-customers.controller';
import { CustomersService } from './customers.service';

@Module({ controllers: [AccountController, AdminCustomersController], providers: [CustomersService] })
export class CustomersModule {}
