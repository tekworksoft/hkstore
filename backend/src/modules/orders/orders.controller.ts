import { BadRequestException, Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { MAX_UPLOAD_BYTES } from '../media/storage.service';
import { ApiBearerAuth, ApiConsumes, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUrl, Length, MaxLength, Min } from 'class-validator';
import { Response } from 'express';
import { AuthUser, CurrentUser, Public, StaffOnly, InArea } from '../../common/auth/auth.decorators';
import { PageQueryDto } from '../../common/http/pagination';
import { toCsv } from '../../common/utils/csv';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { OrdersService, OrderStatus, STATUS_FLOW } from './orders.service';

class TrackOrderDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) number: number;
  @ApiProperty() @IsEmail() email: string;
}

class AdminOrderQuery extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(Object.keys(STATUS_FLOW)) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['unpaid', 'pending', 'paid', 'failed', 'refunded', 'partially_refunded']) paymentStatus?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['unfulfilled', 'packed', 'shipped', 'delivered', 'returned']) fulfillmentStatus?: string;
  @ApiPropertyOptional({ enum: ['to_check'] }) @IsOptional() @IsIn(['to_check']) receipt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
}

class TransitionDto {
  @ApiProperty({ enum: Object.keys(STATUS_FLOW) }) @IsIn(Object.keys(STATUS_FLOW)) status: OrderStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

class ShipDto {
  @ApiProperty() @IsString() @Length(2, 60) carrier: string;
  @ApiProperty() @IsString() @Length(3, 80) trackingNumber: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_protocol: true, protocols: ['https', 'http'] }) trackingUrl?: string;
}

class RefundDto {
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() restock?: boolean;
}

class NoteDto {
  @ApiProperty() @IsString() @Length(1, 1000) message: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() customerVisible?: boolean;
}

const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const receiptUpload = FileInterceptor('file', {
  storage: memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_, file, cb) => cb(RECEIPT_TYPES.includes(file.mimetype) ? null : new BadRequestException('Upload a JPG, PNG or WebP image of your receipt.'), RECEIPT_TYPES.includes(file.mimetype)),
});

class ReceiptDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) reference?: string;
}

class RejectReceiptDto {
  @ApiProperty() @IsString() @Length(3, 300) note: string;
}

class MarkPaidDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) reference?: string;
}

@ApiTags('orders')
@Controller('orders')
export class PublicOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Public()
  @Post('track')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  track(@CurrentStore() store: StoreContext, @Body() dto: TrackOrderDto) {
    return this.orders.track(store.id, dto.number, dto.email);
  }

  @Public()
  @Get('by-token/:token')
  @Header('Cache-Control', 'no-store')
  byToken(@CurrentStore() store: StoreContext, @Param('token') token: string) {
    return this.orders.byAccessToken(store.id, token);
  }

  @Public()
  @Post('by-token/:token/receipt')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(receiptUpload)
  @Throttle({ default: { limit: 6, ttl: 600_000 } })
  receipt(@CurrentStore() store: StoreContext, @Param('token') token: string, @Body() dto: ReceiptDto, @UploadedFile() file: Express.Multer.File) {
    return this.orders.submitReceipt(store.id, token, file, dto.reference);
  }
}

@ApiTags('account')
@ApiBearerAuth()
@Controller('account/orders')
export class AccountOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Query() query: PageQueryDto) {
    return this.orders.customerOrders(store.id, user.id, query);
  }

  @Get(':id')
  get(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.forCustomer(store.id, user.id, id);
  }
}

@ApiTags('admin:orders')
@ApiBearerAuth()
@StaffOnly()
@InArea('orders')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list(@CurrentStore() store: StoreContext, @Query() query: AdminOrderQuery) {
    return this.orders.adminList(store.id, query);
  }

  @Get('export')
  async export(@CurrentStore() store: StoreContext, @Query() query: AdminOrderQuery, @Res() res: Response) {
    const rows = await this.orders.exportRows(store.id, query);
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="orders-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(toCsv(rows.map((r) => ({ ...r, placed_at: new Date(r.placed_at).toISOString() }))));
  }

  @Get(':id')
  get(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.detail(store.id, id);
  }

  @Patch(':id/status')
  async transition(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TransitionDto, @CurrentUser() user: AuthUser) {
    await this.orders.assertInStore(store.id, id);
    await this.orders.transition(id, dto.status, user.id, dto.note);
    return this.orders.detail(store.id, id);
  }

  @Post(':id/ship')
  async ship(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ShipDto, @CurrentUser() user: AuthUser) {
    await this.orders.assertInStore(store.id, id);
    await this.orders.ship(id, dto, user.id);
    return this.orders.detail(store.id, id);
  }

  @Get(':id/receipt')
  async receiptImage(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const data = await this.orders.receiptImage(store.id, id);
    res.setHeader('content-type', 'image/webp');
    res.setHeader('cache-control', 'private, max-age=300');
    res.send(data);
  }

  @Post(':id/receipt/approve')
  async approveReceipt(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.orders.approveReceipt(store.id, id, user.id);
    return this.orders.detail(store.id, id);
  }

  @Post(':id/receipt/reject')
  async rejectReceipt(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectReceiptDto, @CurrentUser() user: AuthUser) {
    await this.orders.rejectReceipt(store.id, id, user.id, dto.note);
    return this.orders.detail(store.id, id);
  }

  @Post(':id/mark-paid')
  async markPaid(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkPaidDto, @CurrentUser() user: AuthUser) {
    const order = await this.orders.detail(store.id, id);
    await this.orders.markPaid(id, { provider: order.payment_provider, reference: dto.reference ?? null }, user.id);
    return this.orders.detail(store.id, id);
  }

  @Post(':id/refunds')
  async refund(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RefundDto, @CurrentUser() user: AuthUser) {
    await this.orders.assertInStore(store.id, id);
    await this.orders.refund(id, dto, user.id);
    return this.orders.detail(store.id, id);
  }

  @Post(':id/notes')
  note(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: NoteDto, @CurrentUser() user: AuthUser) {
    return this.orders.addNote(store.id, id, dto.message, user.id, Boolean(dto.customerVisible));
  }
}
