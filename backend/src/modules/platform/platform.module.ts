import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Module, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Transform, Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { AdminOnly, AuthUser, CurrentUser, Public, SuperAdminOnly } from '../../common/auth/auth.decorators';
import { PageQueryDto } from '../../common/http/pagination';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { MAX_UPLOAD_BYTES, StorageService } from '../media/storage.service';
import { PlatformService } from './platform.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

class CreateStoreDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 60) name: string;
  @ApiProperty() @Transform(lower) @Matches(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, { message: 'Use 3–40 lowercase letters, numbers or dashes.' }) slug: string;
  @ApiProperty() @IsUUID() planId: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{3}$/) currency?: string;
}

class PaymentDto {
  @ApiProperty() @IsUUID() planId: string;
  @ApiProperty() @IsString() @MaxLength(40) method: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(120) reference?: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) amount: number;
}

class DomainDto {
  @ApiProperty() @IsString() @Length(4, 253) domain: string;
}

class StoreQuery extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['pending_payment', 'pending_review', 'active', 'suspended', 'cancelled']) status?: string;
  @ApiPropertyOptional({ enum: ['receipt', 'expiring'] }) @IsOptional() @IsIn(['receipt', 'expiring']) attention?: string;
}

class StoreNoteDto {
  @ApiProperty() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @Length(1, 2000) body: string;
}

class AuditQuery extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() storeId?: string;
}

class PaymentQuery extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['submitted', 'approved', 'rejected']) status?: string;
}

class UpdateStoreDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['pending_payment', 'pending_review', 'active', 'suspended', 'cancelled']) status?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() planId?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() currentPeriodEnd?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(3660) extendDays?: number;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(300) suspendedReason?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsIn(['none', 'pending', 'verified', 'active', 'failed']) domainStatus?: string;
}

class ReviewDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

class UpdateUserDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['user', 'super_admin']) platformRole?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['active', 'suspended']) status?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(100) maxStores?: number | null;
}

class SettingValueDto {
  @ApiProperty({ type: Object }) @IsObject() value: Record<string, unknown>;
}

const receiptUpload = FileInterceptor('file', {
  storage: memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_, file, cb) => cb(RECEIPT_TYPES.includes(file.mimetype) ? null : new BadRequestException('Upload a JPG, PNG or WebP image of your receipt.'), RECEIPT_TYPES.includes(file.mimetype)),
});

const sendImage = (res: Response, data: Buffer) => {
  res.setHeader('content-type', 'image/webp');
  res.setHeader('cache-control', 'private, max-age=300');
  res.send(data);
};

@ApiTags('platform')
@Controller('platform')
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}

  @Public()
  @Get('public')
  info() {
    return this.platform.publicInfo();
  }

  @Public()
  @Get('slug-available')
  slug(@Query('slug') slug = '') {
    return this.platform.slugAvailable(slug);
  }

  @ApiBearerAuth()
  @Post('stores')
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateStoreDto) {
    return this.platform.createStore(user, dto);
  }

  @ApiBearerAuth()
  @Get('allowance')
  allowance(@CurrentUser() user: AuthUser) {
    return this.platform.storeAllowance(user.id).then((a) => ({ ...a, unlimited: user.platformRole === 'super_admin', trialAvailable: !a.trial_used_at }));
  }

  @ApiBearerAuth()
  @Get('my-stores')
  mine(@CurrentUser() user: AuthUser) {
    return this.platform.myStores(user);
  }

  @ApiBearerAuth()
  @Get('payment-methods')
  methods() {
    return this.platform.paymentMethods();
  }

  @ApiBearerAuth()
  @Get('payments/:id/receipt')
  async receipt(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Res() res: Response) {
    sendImage(res, await this.platform.receipt(id, user));
  }
}

class DeleteOwnStoreDto {
  @ApiProperty() @IsString() @Length(1, 80) confirm!: string;
}

@ApiTags('admin:billing')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin')
export class StoreBillingController {
  constructor(private readonly platform: PlatformService) {}

  @Get('billing')
  billing(@CurrentStore() store: StoreContext) {
    return this.platform.billing(store);
  }

  @Post('billing/payments')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(receiptUpload)
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  pay(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Body() dto: PaymentDto, @UploadedFile() file: Express.Multer.File) {
    return this.platform.submitPayment(store, user, dto, file);
  }

  @Get('domain')
  domain(@CurrentStore() store: StoreContext) {
    return this.platform.domain(store);
  }

  @Put('domain')
  setDomain(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Body() dto: DomainDto) {
    return this.platform.setDomain(store, dto.domain, user);
  }

  @Post('domain/check')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  check(@CurrentStore() store: StoreContext) {
    return this.platform.checkDomain(store);
  }

  @Delete('domain')
  removeDomain(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser) {
    return this.platform.removeDomain(store, user);
  }

  @Post('store/delete')
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  async deleteOwnStore(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Body() dto: DeleteOwnStoreDto) {
    await this.platform.deleteOwnStore(store, user, dto.confirm);
  }
}

@ApiTags('platform:admin')
@ApiBearerAuth()
@SuperAdminOnly()
@Controller('platform/admin')
export class SuperAdminController {
  constructor(
    private readonly platform: PlatformService,
    private readonly storage: StorageService,
  ) {}

  @Get('overview')
  overview() {
    return this.platform.overview();
  }

  @Get('stores')
  stores(@Query() query: StoreQuery) {
    return this.platform.listStores(query);
  }

  @Get('domains')
  domains() {
    return this.platform.domainsOverview();
  }

  @Post('domains/:storeId/check')
  checkDomain(@Param('storeId', ParseUUIDPipe) storeId: string) {
    return this.platform.checkDomainFor(storeId);
  }

  @Get('stores/:id')
  store(@Param('id', ParseUUIDPipe) id: string) {
    return this.platform.storeDetail(id);
  }

  @Get('stores/:id/notes')
  notes(@Param('id', ParseUUIDPipe) id: string) {
    return this.platform.storeNotes(id);
  }

  @Post('stores/:id/notes')
  addNote(@Param('id', ParseUUIDPipe) id: string, @Body() dto: StoreNoteDto, @CurrentUser() user: AuthUser) {
    return this.platform.addStoreNote(id, dto.body, user);
  }

  @Delete('stores/:id/notes/:noteId')
  @HttpCode(204)
  async deleteNote(@Param('id', ParseUUIDPipe) id: string, @Param('noteId', ParseUUIDPipe) noteId: string, @CurrentUser() user: AuthUser) {
    await this.platform.deleteStoreNote(id, noteId, user);
  }

  @Get('audit')
  auditLog(@Query() query: AuditQuery) {
    return this.platform.platformAudit(query);
  }

  @Patch('stores/:id')
  updateStore(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStoreDto, @CurrentUser() user: AuthUser) {
    return this.platform.updateStore(id, dto, user);
  }

  @Delete('stores/:id')
  @HttpCode(204)
  async deleteStore(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.platform.deleteStore(id, user);
  }

  @Get('payments')
  payments(@Query() query: PaymentQuery) {
    return this.platform.listPayments(query);
  }

  @Post('payments/:id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto, @CurrentUser() user: AuthUser) {
    return this.platform.reviewPayment(id, 'approve', dto.note, user);
  }

  @Post('payments/:id/reject')
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto, @CurrentUser() user: AuthUser) {
    return this.platform.reviewPayment(id, 'reject', dto.note, user);
  }

  @Get('users')
  users(@Query() query: PageQueryDto) {
    return this.platform.users(query);
  }

  @Post('users/:id/two-step/reset')
  @HttpCode(200)
  resetTwoStep(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.platform.resetTwoStep(id, user);
  }

  @Patch('users/:id')
  @HttpCode(204)
  async updateUser(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto, @CurrentUser() user: AuthUser) {
    await this.platform.updateUser(id, dto, user);
  }

  @Get('settings/:key')
  setting(@Param('key') key: string) {
    if (!['payment_methods', 'platform', 'limits', 'services'].includes(key)) throw new BadRequestException('Unknown setting');
    return this.platform.getSetting(key);
  }

  @Put('settings/:key')
  saveSetting(@Param('key') key: string, @Body() dto: SettingValueDto) {
    if (!['payment_methods', 'platform', 'limits', 'services'].includes(key)) throw new BadRequestException('Unknown setting');
    return this.platform.setSetting(key, dto.value);
  }

  @Post('media')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  upload(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Attach an image file.');
    return this.storage.storeImage('store-media', 'platform', file);
  }

  @Get('notifications')
  notifications(@Query() query: PageQueryDto) {
    return this.platform.platformNotifications(query);
  }

  @Post('sweep')
  sweep() {
    return this.platform.sweep();
  }
}

@Module({ controllers: [PlatformController, StoreBillingController, SuperAdminController], providers: [PlatformService] })
export class PlatformModule {}
