import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Patch, Post, Query, Req, Type, ValidationPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type as TypeOf } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsUUID, Max, Min, ValidateIf, ValidateNested } from 'class-validator';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { Area, AuthUser, CurrentUser, InArea, Role, Roles, SuperAdminOnly } from '../auth/auth.decorators';
import { OptionalStore, StoreContext } from '../store/store-context';
import { DatabaseService } from '../database/database.service';
import { ident, insertSql, pickColumns, QueryBuilder, updateSql } from '../database/sql';
import { clientIp } from '../http/request-context';
import { orderBy, pageWindow, PageQueryDto, toPage } from '../http/pagination';
import { slugify } from '../utils/text';

export interface CrudConfig {
  path: string;
  table: string;
  entity: string;
  columns: readonly string[];
  createDto: Type<object>;
  updateDto: Type<object>;
  sortable: Record<string, string>;
  defaultOrder: string;
  searchColumns?: string[];
  filters?: Record<string, string>;
  select?: string;
  roles?: Exclude<Role, 'customer'>[];
  slugFrom?: string;
  platform?: boolean;
  reorder?: 'flat' | 'tree';
  area?: Area;
}

export class ReorderItemDto {
  @ApiProperty() @IsUUID() id: string;
  @ApiProperty() @IsInt() @Min(0) @Max(100_000) sortOrder: number;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() parentId?: string | null;
}

export class ReorderDto {
  @ApiProperty({ type: [ReorderItemDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000) @ValidateNested({ each: true }) @TypeOf(() => ReorderItemDto) items: ReorderItemDto[];
}

const scopeOf = (config: CrudConfig, store?: StoreContext) => {
  if (config.platform) return null;
  if (!store) throw new BadRequestException('Choose a store first.');
  return store.id;
};

const bodyPipe = (expectedType: Type<object>) =>
  new ValidationPipe({ expectedType, whitelist: true, forbidNonWhitelisted: true, transform: true });

@Injectable()
export class CrudService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async list(config: CrudConfig, storeId: string | null, query: PageQueryDto, raw: Record<string, unknown> = {}) {
    const qb = new QueryBuilder();
    if (storeId) qb.where(`store_id = ?`, storeId);
    if (query.q && config.searchColumns?.length) {
      const term = `%${query.q}%`;
      qb.where(`(${config.searchColumns.map((c) => `${ident(c)}::text ilike ?`).join(' or ')})`, ...config.searchColumns.map(() => term));
    }
    for (const [param, column] of Object.entries(config.filters ?? {})) {
      const value = raw[param];
      if (typeof value === 'string' && value.length) qb.where(`${ident(column)}::text = ?`, value);
    }
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select ${config.select ?? '*'}, count(*) over() as total_count from ${ident(config.table)} ${qb.whereSql}
       order by ${orderBy(query.sort, query.direction, config.sortable, config.defaultOrder)}
       limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows, query);
  }

  get(config: CrudConfig, storeId: string | null, id: string) {
    return this.db.one(
      `select ${config.select ?? '*'} from ${ident(config.table)} where id = $1${storeId ? ' and store_id = $2' : ''}`,
      storeId ? [id, storeId] : [id],
      config.entity,
    );
  }

  async create(config: CrudConfig, storeId: string | null, dto: object, actor: AuthUser, ip: string | null) {
    const data = this.prepare(config, dto, true);
    const row = await this.db.one(...insertSql(config.table, storeId ? { ...data, store_id: storeId } : data));
    await this.audit.log({ storeId, actorId: actor.id, action: 'create', entity: config.entity, entityId: row.id, data, ip });
    return row;
  }

  async update(config: CrudConfig, storeId: string | null, id: string, dto: object, actor: AuthUser, ip: string | null) {
    await this.get(config, storeId, id);
    const data = this.prepare(config, dto, false);
    const [sql, params] = updateSql(config.table, id, data);
    const row = await this.db.one(sql, params, config.entity);
    await this.audit.log({ storeId, actorId: actor.id, action: 'update', entity: config.entity, entityId: id, data, ip });
    return row;
  }

  async remove(config: CrudConfig, storeId: string | null, id: string, actor: AuthUser, ip: string | null) {
    await this.db.one(`delete from ${ident(config.table)} where id = $1${storeId ? ' and store_id = $2' : ''} returning id`, storeId ? [id, storeId] : [id], config.entity);
    await this.audit.log({ storeId, actorId: actor.id, action: 'delete', entity: config.entity, entityId: id, ip });
  }

  async reorder(config: CrudConfig, storeId: string | null, items: ReorderItemDto[], actor: AuthUser, ip: string | null) {
    if (!config.reorder) throw new BadRequestException('This list cannot be reordered.');
    const ids = items.map((i) => i.id);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Each item can appear only once.');
    const table = ident(config.table);
    const scope = storeId ? ' and store_id = $2' : '';
    await this.db.transaction(async (tx) => {
      const rows = await tx.many<{ id: string }>(`select id from ${table} where id = any($1::uuid[])${scope} for update`, storeId ? [ids, storeId] : [ids]);
      if (rows.length !== ids.length) throw new BadRequestException('Some items were not found. Reload the page and try again.');
      if (config.reorder === 'tree') {
        const all = await tx.many<{ id: string; parent_id: string | null }>(`select id, parent_id from ${table}${storeId ? ' where store_id = $1' : ''}`, storeId ? [storeId] : []);
        const parents = new Map(all.map((r) => [r.id, r.parent_id]));
        for (const item of items) if (item.parentId !== undefined) parents.set(item.id, item.parentId);
        for (const item of items) {
          if (item.parentId && !parents.has(item.parentId)) throw new BadRequestException('A parent was not found.');
          const seen = new Set<string>();
          let cursor: string | null | undefined = item.id;
          while (cursor) {
            if (seen.has(cursor)) throw new BadRequestException('A category cannot be placed inside itself.');
            seen.add(cursor);
            cursor = parents.get(cursor) ?? null;
          }
        }
      }
      for (const item of items) {
        if (config.reorder === 'tree' && item.parentId !== undefined) {
          await tx.exec(`update ${table} set sort_order = $2, parent_id = $3 where id = $1`, [item.id, item.sortOrder, item.parentId]);
        } else {
          await tx.exec(`update ${table} set sort_order = $2 where id = $1`, [item.id, item.sortOrder]);
        }
      }
    });
    await this.audit.log({ storeId, actorId: actor.id, action: 'reorder', entity: config.entity, data: { count: items.length }, ip });
    return { updated: items.length };
  }

  private prepare(config: CrudConfig, dto: object, creating: boolean) {
    const data = pickColumns(dto, config.columns);
    if (config.slugFrom && config.columns.includes('slug')) {
      if (typeof data.slug === 'string') data.slug = slugify(data.slug);
      else if (creating && typeof data[config.slugFrom] === 'string') data.slug = slugify(data[config.slugFrom] as string);
    }
    return data;
  }
}

export function createCrudController(config: CrudConfig): Type<unknown> {
  const access = config.platform ? SuperAdminOnly() : Roles(...(config.roles ?? ['staff', 'admin']));

  @ApiTags(`${config.platform ? 'platform' : 'admin'}:${config.path}`)
  @ApiBearerAuth()
  @access
  @(config.area ? InArea(config.area) : () => undefined)
  @Controller(`${config.platform ? 'platform' : 'admin'}/${config.path}`)
  class GeneratedCrudController {
    constructor(readonly crud: CrudService) {}

    @Get()
    list(@Query() query: PageQueryDto, @Req() req: Request, @OptionalStore() store?: StoreContext) {
      return this.crud.list(config, scopeOf(config, store), query, req.query as Record<string, unknown>);
    }

    @Post('reorder')
    @HttpCode(200)
    @ApiBody({ type: ReorderDto })
    reorder(@Body(bodyPipe(ReorderDto)) dto: ReorderDto, @CurrentUser() user: AuthUser, @Req() req: Request, @OptionalStore() store?: StoreContext) {
      return this.crud.reorder(config, scopeOf(config, store), dto.items, user, clientIp(req));
    }

    @Get(':id')
    get(@Param('id', ParseUUIDPipe) id: string, @OptionalStore() store?: StoreContext) {
      return this.crud.get(config, scopeOf(config, store), id);
    }

    @Post()
    @ApiBody({ type: config.createDto })
    create(@Body(bodyPipe(config.createDto)) dto: object, @CurrentUser() user: AuthUser, @Req() req: Request, @OptionalStore() store?: StoreContext) {
      return this.crud.create(config, scopeOf(config, store), dto, user, clientIp(req));
    }

    @Patch(':id')
    @ApiBody({ type: config.updateDto })
    update(@Param('id', ParseUUIDPipe) id: string, @Body(bodyPipe(config.updateDto)) dto: object, @CurrentUser() user: AuthUser, @Req() req: Request, @OptionalStore() store?: StoreContext) {
      return this.crud.update(config, scopeOf(config, store), id, dto, user, clientIp(req));
    }

    @Delete(':id')
    @HttpCode(204)
    async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Req() req: Request, @OptionalStore() store?: StoreContext) {
      await this.crud.remove(config, scopeOf(config, store), id, user, clientIp(req));
    }
  }

  Object.defineProperty(GeneratedCrudController, 'name', { value: `${config.entity.replace(/\W/g, '')}CrudController` });
  return GeneratedCrudController;
}
