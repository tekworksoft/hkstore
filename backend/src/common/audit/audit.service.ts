import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService, Tx } from '../database/database.service';

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string | number | null;
  data?: unknown;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly db: DatabaseService) {}

  async log(entry: AuditEntry, tx: Tx = this.db) {
    try {
      await tx.exec(
        `insert into audit_logs (actor_id, action, entity, entity_id, data, ip) values ($1, $2, $3, $4, $5, $6)`,
        [entry.actorId ?? null, entry.action, entry.entity, entry.entityId?.toString() ?? null, entry.data ? JSON.stringify(entry.data) : null, entry.ip ?? null],
      );
    } catch (error) {
      this.logger.warn(`Audit log write failed: ${(error as Error).message}`);
    }
  }
}
