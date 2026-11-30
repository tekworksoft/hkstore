import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class PageQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 24, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 24;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  sort?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  direction?: 'asc' | 'desc';
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export function pageWindow(query: Pick<PageQueryDto, 'page' | 'pageSize'>) {
  const pageSize = query.pageSize ?? 24;
  const page = query.page ?? 1;
  return { limit: pageSize, offset: (page - 1) * pageSize, page, pageSize };
}

export function toPage<T extends { total_count?: number }>(rows: T[], query: Pick<PageQueryDto, 'page' | 'pageSize'>): Page<Omit<T, 'total_count'>> {
  const { page, pageSize } = pageWindow(query);
  const total = rows[0]?.total_count ?? 0;
  const items = rows.map(({ total_count, ...rest }) => rest);
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export function orderBy(sort: string | undefined, direction: string | undefined, allowed: Record<string, string>, fallback: string) {
  const column = sort && allowed[sort];
  if (!column) return fallback;
  return `${column} ${direction === 'asc' ? 'asc' : 'desc'} nulls last`;
}
