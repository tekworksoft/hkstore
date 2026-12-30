import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthGuard } from './common/auth/auth.guard';
import { DatabaseModule } from './common/database/database.module';
import { AllExceptionsFilter } from './common/http/exception.filter';
import { ConfigModule } from './config/config.module';
import { CoreModule } from './core.module';
import { CartModule } from './modules/cart/cart.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { ContentModule } from './modules/content/content.module';
import { CustomersModule } from './modules/customers/customers.module';
import { DevelopersModule } from './modules/developers/developers.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PlatformModule } from './modules/platform/platform.module';
import { ProductsModule } from './modules/products/products.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ResourcesModule } from './modules/resources/resources.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { SeoModule } from './modules/seo/seo.module';
import { ServicesModule } from './modules/services/services.module';
import { SetupModule } from './modules/setup/setup.module';
import { SupportModule } from './modules/support/support.module';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    CoreModule,
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    InventoryModule,
    CatalogModule,
    CartModule,
    OrdersModule,
    ProductsModule,
    CustomersModule,
    ResourcesModule,
    ReviewsModule,
    SupportModule,
    ContentModule,
    ReportsModule,
    SeoModule,
    SetupModule,
    ServicesModule,
    PlatformModule,
    DevelopersModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
