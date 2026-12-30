import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject, IsString, Length } from 'class-validator';
import { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import { AuthUser, CurrentUser, StaffOnly, InArea } from '../../common/auth/auth.decorators';
import { clientIp } from '../../common/http/request-context';
import { toCsv } from '../../common/utils/csv';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from '../media/storage.service';
import { BulkProductDto, ImageMetaDto, ImageUrlDto, ProductAdminQuery, QuickEditDto, ProductDto, ReorderImagesDto, UpdateProductDto } from './product.dto';
import { EXPORT_COLUMNS, ProductsService } from './products.service';

const imageUpload = FileInterceptor('file', {
  storage: memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_, file, cb) => cb(ALLOWED_IMAGE_TYPES.includes(file.mimetype) ? null : new BadRequestException('Unsupported image type'), ALLOWED_IMAGE_TYPES.includes(file.mimetype)),
});

const IMPORT_KEYS = new Set([...EXPORT_COLUMNS, 'image_urls']);

class ImportRowsDto {
  @ApiProperty({ type: [Object] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsObject({ each: true }) rows: Record<string, string>[];
}

class LookupQuery {
  @ApiProperty() @IsString() @Length(1, 64) code: string;
}

const csvUpload = FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

@ApiTags('admin:products')
@ApiBearerAuth()
@StaffOnly()
@InArea('products')
@Controller('admin/products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  private actor(store: StoreContext, user: AuthUser, req: Request) {
    return { id: user.id, ip: clientIp(req), storeId: store.id };
  }

  @Get()
  list(@CurrentStore() store: StoreContext, @Query() query: ProductAdminQuery) {
    return this.products.list(store.id, query);
  }

  @Get('export')
  async export(@CurrentStore() store: StoreContext, @Res() res: Response) {
    const rows = await this.products.exportRows(store.id);
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="products-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(toCsv(rows, EXPORT_COLUMNS));
  }

  @Post('import')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(csvUpload)
  import(@UploadedFile() file: Express.Multer.File, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    if (!file) throw new BadRequestException('Attach a CSV file.');
    return this.products.importCsv(file.buffer.toString('utf8'), this.actor(store, user, req));
  }

  @Post('import-rows')
  importRows(@Body() dto: ImportRowsDto, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    const rows = dto.rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k, v]) => IMPORT_KEYS.has(k) && typeof v === 'string' && v.length <= 20000).map(([k, v]) => [k, String(v)])));
    return this.products.importRows(rows, this.actor(store, user, req));
  }

  @Get('lookup')
  lookup(@CurrentStore() store: StoreContext, @Query() query: LookupQuery) {
    return this.products.lookup(store.id, query.code);
  }

  @Post('bulk')
  bulk(@Body() dto: BulkProductDto, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    return this.products.bulk(dto, this.actor(store, user, req));
  }

  @Get(':id')
  get(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.products.get(store.id, id);
  }

  @Post()
  create(@Body() dto: ProductDto, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    return this.products.create(dto, this.actor(store, user, req));
  }

  @Patch(':id/quick')
  quick(@Param('id', ParseUUIDPipe) id: string, @Body() dto: QuickEditDto, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    return this.products.quickEdit(id, dto, this.actor(store, user, req));
  }

  @Post(':id/duplicate')
  duplicate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    return this.products.duplicate(id, this.actor(store, user, req));
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    return this.products.update(id, dto, this.actor(store, user, req));
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    return this.products.remove(id, this.actor(store, user, req));
  }

  @Post(':id/images')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(imageUpload)
  addImage(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File, @Body('alt') alt: string, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    if (!file) throw new BadRequestException('Attach an image file.');
    return this.products.addImage(id, file, alt, this.actor(store, user, req));
  }

  @Post(':id/images/url')
  addImageUrl(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ImageUrlDto, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    return this.products.addImageUrl(id, dto.url, dto.alt, this.actor(store, user, req));
  }

  @Put(':id/images/order')
  reorder(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReorderImagesDto) {
    return this.products.reorderImages(store.id, id, dto.ids);
  }

  @Patch(':id/images/:imageId')
  updateImage(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Param('imageId', ParseUUIDPipe) imageId: string, @Body() dto: ImageMetaDto) {
    return this.products.updateImage(store.id, id, imageId, dto);
  }

  @Delete(':id/images/:imageId')
  @HttpCode(204)
  async removeImage(@Param('id', ParseUUIDPipe) id: string, @Param('imageId', ParseUUIDPipe) imageId: string, @CurrentUser() user: AuthUser, @Req() req: Request, @CurrentStore() store: StoreContext) {
    await this.products.removeImage(id, imageId, this.actor(store, user, req));
  }
}
