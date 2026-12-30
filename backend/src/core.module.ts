import { Global, Module } from '@nestjs/common';
import { AuditService } from './common/audit/audit.service';
import { AuthGuard } from './common/auth/auth.guard';
import { TokenVerifier } from './common/auth/token-verifier.service';
import { StoreResolver } from './common/store/store-context';
import { PlatformSettingsService, SettingsService } from './modules/content/settings.service';
import { BrevoClient } from './modules/email/brevo.client';
import { EmailService } from './modules/email/email.service';
import { StorageService } from './modules/media/storage.service';
import { DevelopersService } from './modules/developers/developers.service';
import { NotificationsService } from './modules/notifications/notifications.service';

const shared = [DevelopersService, AuditService, TokenVerifier, StoreResolver, AuthGuard, SettingsService, PlatformSettingsService, BrevoClient, EmailService, StorageService, NotificationsService];

@Global()
@Module({ providers: shared, exports: shared })
export class CoreModule {}
