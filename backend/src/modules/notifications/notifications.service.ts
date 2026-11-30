import { Injectable } from '@nestjs/common';
import { DatabaseService, Tx } from '../../common/database/database.service';
import { pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';

export interface NotificationInput {
  userId?: string | null;
  audience?: 'customer' | 'admin';
  type: string;
  title: string;
  body?: string;
  link?: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly db: DatabaseService) {}

  async notify(input: NotificationInput, tx: Tx = this.db) {
    if ((input.audience ?? 'customer') === 'customer' && !input.userId) return;
    await tx.exec(`insert into notifications (user_id, audience, type, title, body, link) values ($1, $2, $3, $4, $5, $6)`, [
      input.userId ?? null, input.audience ?? 'customer', input.type, input.title, input.body ?? null, input.link ?? null,
    ]);
  }

  async listForUser(userId: string | null, audience: 'customer' | 'admin', query: PageQueryDto) {
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select *, count(*) over() as total_count from notifications
       where audience = $1 and ($1 = 'admin' or user_id = $2)
       order by created_at desc limit $3 offset $4`,
      [audience, userId, limit, offset],
    );
    const { count } = await this.db.one<{ count: number }>(
      `select count(*)::int as count from notifications where audience = $1 and ($1 = 'admin' or user_id = $2) and read_at is null`,
      [audience, userId],
    );
    return { ...toPage(rows, query), unread: count };
  }

  async markRead(userId: string | null, audience: 'customer' | 'admin', ids?: string[]) {
    await this.db.exec(
      `update notifications set read_at = now()
       where read_at is null and audience = $1 and ($1 = 'admin' or user_id = $2) and ($3::uuid[] is null or id = any($3))`,
      [audience, userId, ids?.length ? ids : null],
    );
  }
}
