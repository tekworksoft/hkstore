import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, ValidateNested } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export class AddressDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 120) fullName: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 200) line1: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(200) line2?: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(1, 120) city: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(120) region?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(20) postalCode?: string;
  @ApiProperty({ example: 'US' }) @Transform(upper) @Matches(/^[A-Z]{2}$/) country: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @Matches(/^[+\d\s().-]{6,24}$/) phone?: string;
}

export class QuoteDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() shippingMethodId?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(upper) @Matches(/^[A-Z]{2}$/) country?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) region?: string;
}

export class PlaceOrderDto {
  @ApiProperty() @Transform(trim) @IsEmail() @MaxLength(200) email: string;
  @ApiProperty({ type: AddressDto }) @ValidateNested() @Type(() => AddressDto) shippingAddress: AddressDto;
  @ApiPropertyOptional({ type: AddressDto }) @IsOptional() @ValidateNested() @Type(() => AddressDto) billingAddress?: AddressDto;
  @ApiProperty() @IsUUID() shippingMethodId: string;
  @ApiProperty({ example: 'manual' }) @IsString() @MaxLength(40) paymentProvider: string;
  @ApiPropertyOptional({ example: 'cod', description: 'cod, bank, easypaisa or jazzcash when paymentProvider is manual' }) @IsOptional() @IsIn(['cod', 'bank', 'easypaisa', 'jazzcash']) paymentMethod?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() saveAddress?: boolean;
  @ApiPropertyOptional({ description: 'Total shown to the customer; the order is rejected if the server total differs' })
  @IsOptional() @Type(() => Number) expectedTotal?: number;
}
