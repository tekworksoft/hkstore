import { Injectable, NotFoundException, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient, QueryResultRow, types } from 'pg';
import { AppConfig } from '../../config/app-config';

types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));

type Queryable = Pick<Pool | PoolClient, 'query'>;

export class SqlExecutor {
  constructor(protected readonly client: Queryable) {}

  async many<T extends QueryResultRow = Record<string, any>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const result = await this.client.query<T>(sql, params as any[]);
    return result.rows;
  }

  async maybeOne<T extends QueryResultRow = Record<string, any>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.many<T>(sql, params);
    return rows[0] ?? null;
  }

  async one<T extends QueryResultRow = Record<string, any>>(sql: string, params: unknown[] = [], entity = 'Resource'): Promise<T> {
    const row = await this.maybeOne<T>(sql, params);
    if (!row) throw new NotFoundException(`${entity} not found`);
    return row;
  }

  async exec(sql: string, params: unknown[] = []): Promise<number> {
    const result = await this.client.query(sql, params as any[]);
    return result.rowCount ?? 0;
  }
}

export type Tx = SqlExecutor;

@Injectable()
export class DatabaseService extends SqlExecutor implements OnModuleDestroy {
  readonly pool: Pool;

  constructor(config: AppConfig) {
    const pool = new Pool({
      connectionString: config.env.DATABASE_URL,
      max: config.env.DATABASE_POOL_MAX,
      ssl: config.env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
      idleTimeoutMillis: 30_000,
      statement_timeout: 15_000,
      application_name: 'halkon-api',
    });
    pool.on('connect', (client) => {
      client.query('set search_path to store, public, extensions').catch(() => undefined);
    });
    super(pool);
    this.pool = pool;
  }

  async transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const result = await work(new SqlExecutor(client));
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
