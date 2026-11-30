import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PageQueryDto } from '../../common/http/pagination';

const toBool = ({ value }: { value: unknown }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : undefined);

export const PRODUCT_SORTS = ['relevance', 'newest', 'price_asc', 'price_desc', 'bestselling', 'rating', 'featured'] as const;

export class ProductQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: PRODUCT_SORTS })
  @IsOptional()
  @IsIn(PRODUCT_SORTS as unknown as string[])
  declare sort?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) category?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) collection?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minPrice?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxPrice?: number;
  @ApiPropertyOptional({ description: 'Comma separated tags' }) @IsOptional() @IsString() @MaxLength(200) tags?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() inStock?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() onSale?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() featured?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() bestseller?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) ids?: string;
}
