import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import { AuthUser, CurrentUser, StaffOnly } from '../../common/auth/auth.decorators';
import { clientIp } from '../../common/http/request-context';
import { toCsv } from '../../common/utils/csv';
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from '../media/storage.service';
import { BulkProductDto, ImageMetaDto, ProductAdminQuery, ProductDto, ReorderImagesDto, UpdateProductDto } from './product.dto';
import { EXPORT_COLUMNS, ProductsService } from './products.service';

const imageUpload = FileInterceptor('file', {
  storage: memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_, file, cb) => cb(ALLOWED_IMAGE_TYPES.includes(file.mimetype) ? null : new BadRequestException('Unsupported image type'), ALLOWED_IMAGE_TYPES.includes(file.mimetype)),
});

const csvUpload = FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

@ApiTags('admin:products')
@ApiBearerAuth()
@StaffOnly()
@Controller('admin/products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  private actor(user: AuthUser, req: Request) {
    return { id: user.id, ip: clientIp(req) };
  }

  @Get()
  list(@Query() query: ProductAdminQuery) {
    return this.products.list(query);
  }

  @Get('export')
  async export(@Res() res: Response) {
    const rows = await this.products.exportRows();
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="products-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(toCsv(rows, EXPORT_COLUMNS));
  }

  @Post('import')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(csvUpload)
  import(@UploadedFile() file: Express.Multer.File, @CurrentUser() user: AuthUser, @Req() req: Request) {
    if (!file) throw new BadRequestException('Attach a CSV file.');
    return this.products.importCsv(file.buffer.toString('utf8'), this.actor(user, req));
  }

  @Post('bulk')
  bulk(@Body() dto: BulkProductDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.products.bulk(dto, this.actor(user, req));
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.get(id);
  }

  @Post()
  create(@Body() dto: ProductDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.products.create(dto, this.actor(user, req));
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.products.update(id, dto, this.actor(user, req));
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.products.remove(id, this.actor(user, req));
  }

  @Post(':id/images')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(imageUpload)
  addImage(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File, @Body('alt') alt: string, @CurrentUser() user: AuthUser, @Req() req: Request) {
    if (!file) throw new BadRequestException('Attach an image file.');
    return this.products.addImage(id, file, alt, this.actor(user, req));
  }

  @Put(':id/images/order')
  reorder(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReorderImagesDto) {
    return this.products.reorderImages(id, dto.ids);
  }

  @Patch(':id/images/:imageId')
  updateImage(@Param('id', ParseUUIDPipe) id: string, @Param('imageId', ParseUUIDPipe) imageId: string, @Body() dto: ImageMetaDto) {
    return this.products.updateImage(id, imageId, dto);
  }

  @Delete(':id/images/:imageId')
  @HttpCode(204)
  async removeImage(@Param('id', ParseUUIDPipe) id: string, @Param('imageId', ParseUUIDPipe) imageId: string, @CurrentUser() user: AuthUser, @Req() req: Request) {
    await this.products.removeImage(id, imageId, this.actor(user, req));
  }
}
