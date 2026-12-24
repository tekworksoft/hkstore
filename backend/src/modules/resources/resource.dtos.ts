import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUrl, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf,
} from 'class-validator';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const urlOrPath = { require_tld: false, require_protocol: false, allow_underscores: true };

class SeoFields {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(70) seoTitle?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(170) seoDescription?: string;
}

export class CategoryDto extends SeoFields {
  @ApiProperty() @IsString() @Length(1, 80) name: string;
  @ApiPropertyOptional() @IsOptional() @Matches(SLUG) @MaxLength(80) slug?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() parentId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) imageUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateCategoryDto extends PartialType(CategoryDto) {}

export class CollectionDto extends SeoFields {
  @ApiProperty() @IsString() @Length(1, 80) title: string;
  @ApiPropertyOptional() @IsOptional() @Matches(SLUG) @MaxLength(80) slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) imageUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
}
export class UpdateCollectionDto extends PartialType(CollectionDto) {}

export class DiscountDto {
  @ApiProperty() @IsString() @Matches(/^[A-Za-z0-9_-]{3,32}$/) code: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) description?: string;
  @ApiProperty({ enum: ['percentage', 'fixed', 'free_shipping'] }) @IsIn(['percentage', 'fixed', 'free_shipping']) type: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) value: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) minSubtotal?: number;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() startsAt?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() endsAt?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) usageLimit?: number | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) perCustomerLimit?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateDiscountDto extends PartialType(DiscountDto) {}

export class ShippingMethodDto {
  @ApiProperty() @IsString() @Length(1, 80) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) description?: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) rate: number;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) freeOver?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) minDays?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) maxDays?: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @Length(2, 2, { each: true }) countries?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
}
export class UpdateShippingMethodDto extends PartialType(ShippingMethodDto) {}

export class TaxRateDto {
  @ApiProperty() @IsString() @Length(1, 80) name: string;
  @ApiProperty() @IsString() @Length(2, 2) country: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(80) region?: string | null;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) @Max(0.9999) rate: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() appliesToShipping?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateTaxRateDto extends PartialType(TaxRateDto) {}

export class BannerDto {
  @ApiProperty() @IsString() @Length(1, 120) title: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) subtitle?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) imageUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl(urlOrPath) @MaxLength(500) linkUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) ctaLabel?: string;
  @ApiPropertyOptional({ enum: ['home_hero', 'home_promo', 'announcement'] }) @IsOptional() @IsIn(['home_hero', 'home_promo', 'announcement']) placement?: string;
  @ApiPropertyOptional({ enum: ['dark', 'light'] }) @IsOptional() @IsIn(['dark', 'light']) theme?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() startsAt?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() endsAt?: string | null;
}
export class UpdateBannerDto extends PartialType(BannerDto) {}

export class CustomerGroupDto {
  @ApiProperty() @IsString() @Length(1, 80) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) description?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) discountPercent?: number;
}
export class UpdateCustomerGroupDto extends PartialType(CustomerGroupDto) {}

export class PlanDto {
  @ApiProperty() @IsString() @Length(1, 60) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) description?: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) price: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 3) currency?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(3660) durationDays?: number;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) maxProducts?: number | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) maxStaff?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() customDomain?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isTrial?: boolean;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) @MaxLength(120, { each: true }) features?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
}
export class UpdatePlanDto extends PartialType(PlanDto) {}
