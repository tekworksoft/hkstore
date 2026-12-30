import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUrl, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';
import { PageQueryDto } from '../../common/http/pagination';

export class VariantDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsString() @Matches(/^[A-Za-z0-9._-]{2,64}$/) sku: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) title?: string;
  @ApiPropertyOptional({ type: Object }) @IsOptional() @IsObject() options?: Record<string, string>;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) price?: number | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) compareAtPrice?: number | null;
  @ApiPropertyOptional({ description: 'What one item costs you. Never shown to customers.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) costPrice?: number | null;
  @ApiPropertyOptional({ description: 'The barcode printed on the item (EAN, UPC or your own code).' }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(/^[A-Za-z0-9._/+-]{3,64}$/, { message: 'A barcode can only use letters, numbers and . _ / + -' }) barcode?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(1_000_000) stock?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) lowStockThreshold?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) weightGrams?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ProductDto {
  @ApiProperty() @IsString() @Length(2, 160) title: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(80) slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20000) description?: string;
  @ApiPropertyOptional({ enum: ['draft', 'active', 'archived'] }) @IsOptional() @IsIn(['draft', 'active', 'archived']) status?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() categoryId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) brand?: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) price: number;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) compareAtPrice?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isBestseller?: boolean;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(40, { each: true }) tags?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(3) @IsString({ each: true }) @MaxLength(30, { each: true }) optionNames?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(70) seoTitle?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(170) seoDescription?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsUUID('all', { each: true }) collectionIds?: string[];
  @ApiPropertyOptional({ type: [VariantDto] }) @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => VariantDto) variants?: VariantDto[];
  @ApiPropertyOptional({ type: [String], description: 'Direct https links to product images, added on create.' })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsUrl({ protocols: ['https'], require_protocol: true }, { each: true, message: 'Each image link must start with https://' }) @MaxLength(2000, { each: true }) imageUrls?: string[];
}

export class QuickEditDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) price?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(1_000_000) stock?: number;
  @ApiPropertyOptional({ enum: ['draft', 'active', 'archived'] }) @IsOptional() @IsIn(['draft', 'active', 'archived']) status?: string;
}

export class ImageUrlDto {
  @ApiProperty() @IsUrl({ protocols: ['https'], require_protocol: true }, { message: 'The image link must start with https://' }) @MaxLength(2000) url: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) alt?: string;
}

export class UpdateProductDto extends PartialType(ProductDto) {}

export class ProductAdminQuery extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['draft', 'active', 'archived']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() collectionId?: string;
}

export class BulkProductDto {
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMaxSize(500) @IsUUID('all', { each: true }) ids: string[];
  @ApiProperty({ enum: ['activate', 'draft', 'archive', 'delete', 'feature', 'unfeature', 'bestseller', 'unbestseller', 'add_collection', 'remove_collection', 'set_category'] })
  @IsIn(['activate', 'draft', 'archive', 'delete', 'feature', 'unfeature', 'bestseller', 'unbestseller', 'add_collection', 'remove_collection', 'set_category'])
  action: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() targetId?: string;
}

export class ImageMetaDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) alt?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class ReorderImagesDto {
  @ApiProperty({ type: [String] }) @IsArray() @IsUUID('all', { each: true }) ids: string[];
}
