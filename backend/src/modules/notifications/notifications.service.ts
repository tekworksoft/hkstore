import { Injectable } from '@nestjs/common';
import { DatabaseService, Tx } from '../../common/database/database.service';
import { pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';

export type Audience = 'customer' | 'admin' | 'platform';

export interface NotificationInput {
  storeId?: string | null;
  userId?: string | null;
  audience?: Audience;
  type: string;
  title: string;
  body?: string;
  link?: string;
}

const SCOPE = `audience = $1 and (
  ($1 = 'platform') or
  ($1 = 'admin' and store_id = $2) or
  ($1 = 'customer' and store_id = $2 and user_id = $3)
)`;

@Injectable()
export class NotificationsService {
  constructor(private readonly db: DatabaseService) {}

  async notify(input: NotificationInput, tx: Tx = this.db) {
    const audience = input.audience ?? 'customer';
    if (audience === 'customer' && !input.userId) return;
    await tx.exec(`insert into notifications (store_id, user_id, audience, type, title, body, link) values ($1, $2, $3, $4, $5, $6, $7)`, [
      audience === 'platform' ? null : input.storeId ?? null, input.userId ?? null, audience, input.type, input.title, input.body ?? null, input.link ?? null,
    ]);
  }

  async list(audience: Audience, storeId: string | null, userId: string | null, query: PageQueryDto) {
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select *, count(*) over() as total_count from notifications where ${SCOPE} order by created_at desc limit $4 offset $5`,
      [audience, storeId, userId, limit, offset],
    );
    const { count } = await this.db.one<{ count: number }>(`select count(*)::int as count from notifications where ${SCOPE} and read_at is null`, [audience, storeId, userId]);
    return { ...toPage(rows, query), unread: count };
  }

  async markRead(audience: Audience, storeId: string | null, userId: string | null, ids?: string[]) {
    await this.db.exec(
      `update notifications set read_at = now() where read_at is null and ${SCOPE} and ($4::uuid[] is null or id = any($4))`,
      [audience, storeId, userId, ids?.length ? ids : null],
    );
  }
}
