import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Patch, Post, Query, Req, Type, ValidationPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { AuthUser, CurrentUser, Role, Roles, SuperAdminOnly } from '../auth/auth.decorators';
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
  @Controller(`${config.platform ? 'platform' : 'admin'}/${config.path}`)
  class GeneratedCrudController {
    constructor(readonly crud: CrudService) {}

    @Get()
    list(@Query() query: PageQueryDto, @Req() req: Request, @OptionalStore() store?: StoreContext) {
      return this.crud.list(config, scopeOf(config, store), query, req.query as Record<string, unknown>);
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
