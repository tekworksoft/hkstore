import { Body, Controller, Get, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Length, Min } from 'class-validator';
import { AuthUser, CurrentUser, OptionalAuth, StaffOnly, InArea } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
import { QueryBuilder } from '../../common/database/sql';
import { pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class ContactDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 120) name: string;
  @ApiProperty() @Transform(trim) @IsEmail() email: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 160) subject: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(10, 5000) message: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) orderNumber?: number;
  @ApiPropertyOptional({ description: 'Honeypot field; must be empty' }) @IsOptional() @IsString() website?: string;
}

class ReplyDto {
  @ApiProperty() @IsString() @Length(1, 5000) message: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() close?: boolean;
}

class TicketQuery extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['open', 'pending', 'closed']) status?: string;
}

class TicketStatusDto {
  @ApiProperty() @IsIn(['open', 'pending', 'closed']) status: string;
}

@Injectable()
export class SupportService {
  constructor(
    private readonly db: DatabaseService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(storeId: string, dto: ContactDto, user?: AuthUser) {
    if (dto.website) return { received: true };
    return this.db.transaction(async (tx) => {
      const order = dto.orderNumber ? await tx.maybeOne(`select id from orders where number = $1 and email = $2 and store_id = $3`, [dto.orderNumber, dto.email, storeId]) : null;
      const ticket = await tx.one(
        `insert into support_tickets (store_id, user_id, order_id, name, email, subject) values ($6, $1, $2, $3, $4, $5) returning id`,
        [user?.id ?? null, order?.id ?? null, dto.name, user?.email ?? dto.email, dto.subject, storeId],
      );
      await tx.exec(`insert into support_messages (ticket_id, author_id, body) values ($1, $2, $3)`, [ticket.id, user?.id ?? null, dto.message]);
      const payload = { name: dto.name, email: dto.email, subject: dto.subject, message: dto.message };
      await this.email.enqueue('support_received', { email: dto.email, name: dto.name }, payload, tx, storeId);
      await this.email.notifyStoreAdmins(storeId, 'admin_support', payload, tx);
      await this.notifications.notify({ storeId, audience: 'admin', type: 'support', title: `Support: ${dto.subject}`, body: dto.email, link: `support/${ticket.id}` }, tx);
      return { received: true, id: ticket.id };
    });
  }

  async list(storeId: string, query: TicketQuery, userId?: string) {
    const qb = new QueryBuilder().where(`t.store_id = ?`, storeId);
    qb.whereIf(query.status, `t.status = ?::ticket_status`);
    qb.whereIf(userId, `t.user_id = ?`);
    if (query.q) qb.where(`(t.subject ilike ? or t.email ilike ? or t.name ilike ?)`, `%${query.q}%`, `%${query.q}%`, `%${query.q}%`);
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select t.*, o.number as order_number,
         (select count(*)::int from support_messages m where m.ticket_id = t.id) as message_count,
         (select max(created_at) from support_messages m where m.ticket_id = t.id) as last_message_at,
         (select left(m.body, 140) from support_messages m where m.ticket_id = t.id order by m.created_at desc limit 1) as last_message,
         (select m.is_staff from support_messages m where m.ticket_id = t.id order by m.created_at desc limit 1) as last_from_staff,
         count(*) over() as total_count
       from support_tickets t left join orders o on o.id = t.order_id
       ${qb.whereSql} order by t.status = 'closed', t.updated_at desc limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows, query);
  }

  async detail(storeId: string, id: string, userId?: string) {
    const ticket = await this.db.one(
      `select t.*, o.number as order_number from support_tickets t left join orders o on o.id = t.order_id
       where t.id = $1 and t.store_id = $3 and ($2::uuid is null or t.user_id = $2)`,
      [id, userId ?? null, storeId],
      'Ticket',
    );
    const messages = await this.db.many(
      `select m.id, m.body, m.is_staff, m.created_at, pr.full_name as author_name from support_messages m
       left join profiles pr on pr.id = m.author_id where m.ticket_id = $1 order by m.created_at`,
      [id],
    );
    if (userId) return { ...ticket, messages };
    const [customer, orders] = await Promise.all([
      this.db.one(
        `select count(*)::int as order_count,
           coalesce(sum(total - refunded_total) filter (where payment_status in ('paid', 'partially_refunded')), 0)::numeric(14,2) as total_spent,
           (select phone from profiles where id = $3) as phone
         from orders where store_id = $1 and (user_id = $3 or lower(email) = lower($2))`,
        [storeId, ticket.email, ticket.user_id],
      ),
      this.db.many(
        `select id, number, status, payment_status, total, currency, placed_at, shipping_address->>'phone' as phone, shipping_address->>'city' as city
         from orders where store_id = $1 and (user_id = $3 or lower(email) = lower($2)) order by placed_at desc limit 5`,
        [storeId, ticket.email, ticket.user_id],
      ),
    ]);
    return { ...ticket, messages, customer: { ...customer, phone: customer.phone ?? orders.find((o) => o.phone)?.phone ?? null, city: orders.find((o) => o.city)?.city ?? null }, orders };
  }

  async reply(storeId: string, id: string, dto: ReplyDto, actor: AuthUser) {
    await this.db.transaction(async (tx) => {
      const ticket = await tx.one(`select * from support_tickets where id = $1 and store_id = $2 for update`, [id, storeId], 'Ticket');
      await tx.exec(`insert into support_messages (ticket_id, author_id, is_staff, body) values ($1, $2, true, $3)`, [id, actor.id, dto.message]);
      await tx.exec(`update support_tickets set status = $2::ticket_status where id = $1`, [id, dto.close ? 'closed' : 'pending']);
      await this.email.enqueue('support_reply', { email: ticket.email, name: ticket.name }, { subject: ticket.subject, message: dto.message }, tx, storeId);
      await this.notifications.notify({ storeId, userId: ticket.user_id, type: 'support', title: `Reply: ${ticket.subject}`, link: '/account/support' }, tx);
    });
    return this.detail(storeId, id);
  }

  async setStatus(storeId: string, id: string, status: string) {
    await this.db.one(`update support_tickets set status = $2::ticket_status where id = $1 and store_id = $3 returning id`, [id, status, storeId], 'Ticket');
    return this.detail(storeId, id);
  }
}

@ApiTags('support')
@Controller('support')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post('tickets')
  @OptionalAuth()
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  create(@CurrentStore() store: StoreContext, @Body() dto: ContactDto, @CurrentUser() user?: AuthUser) {
    return this.support.create(store.id, dto, user);
  }

  @Get('tickets')
  @ApiBearerAuth()
  mine(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Query() query: TicketQuery) {
    return this.support.list(store.id, query, user.id);
  }

  @Get('tickets/:id')
  @ApiBearerAuth()
  mineDetail(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.detail(store.id, id, user.id);
  }
}

@ApiTags('admin:support')
@ApiBearerAuth()
@StaffOnly()
@InArea('messages')
@Controller('admin/support')
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  list(@CurrentStore() store: StoreContext, @Query() query: TicketQuery) {
    return this.support.list(store.id, query);
  }

  @Get(':id')
  get(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.detail(store.id, id);
  }

  @Post(':id/reply')
  reply(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReplyDto, @CurrentUser() user: AuthUser) {
    return this.support.reply(store.id, id, dto, user);
  }

  @Patch(':id')
  status(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TicketStatusDto) {
    return this.support.setStatus(store.id, id, dto.status);
  }
}

@Module({ controllers: [SupportController, AdminSupportController], providers: [SupportService] })
export class SupportModule {}
