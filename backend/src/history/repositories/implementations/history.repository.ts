import { Injectable } from '@nestjs/common';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Json } from '../../../database/types.js';
import type { AuditRow } from '../../policies/history-events.js';
import { type HistoryTarget, IHistoryRepository } from '../i.history.repository.js';

const LABELS: EntityLabels = { definite: 'o histórico', indefinite: 'um histórico' };

@Injectable()
export class HistoryRepository extends IHistoryRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async history(targets: readonly HistoryTarget[]): Promise<AuditRow[]> {
    const { data, error } = await this.database.client.rpc('get_record_history', {
      p_targets: targets as unknown as Json,
    });
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      id: row.id,
      tableName: row.table_name,
      recordId: row.record_id,
      operation: row.operation as AuditRow['operation'],
      userId: row.user_id,
      occurredAt: row.occurred_at,
      oldData: row.old_data as AuditRow['oldData'],
      newData: row.new_data as AuditRow['newData'],
    }));
  }

  public async contractIdOf(accountId: string): Promise<string | null> {
    const { data, error } = await this.database.client
      .from('financing_contracts')
      .select('id')
      .eq('account_id', accountId)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data?.id ?? null;
  }
}
