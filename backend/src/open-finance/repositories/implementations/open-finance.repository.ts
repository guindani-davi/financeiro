import type {
  BalanceDivergence,
  ConnectionStatus,
  SyncRunSummary,
  SyncStatus,
} from '@financeiro/shared';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import type { CardBillRow, ImportedTransactionRow } from '../../mappers/pluggy.mapper.js';
import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Json, Tables } from '../../../database/types.js';
import {
  type ConnectionChanges,
  type ConnectionRecord,
  type FinishedSyncRun,
  type InstallmentTemplateItem,
  IOpenFinanceRepository,
  type NewConnectionData,
  type StoredCredentials,
  type UpsertCounts,
} from '../i.open-finance.repository.js';

const PROVIDER = 'pluggy';
const CREDENTIALS: EntityLabels = { definite: 'as credenciais', indefinite: 'credenciais' };
const CONNECTION: EntityLabels = {
  definite: 'a conexão',
  indefinite: 'uma conexão com esse itemId',
};
const SYNC_RUN: EntityLabels = { definite: 'a sincronização', indefinite: 'uma sincronização' };
const TRANSACTIONS: EntityLabels = { definite: 'a transação', indefinite: 'uma transação' };

@Injectable()
export class OpenFinanceRepository extends IOpenFinanceRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;

  public constructor(database: IDatabaseClient, clock: IClock) {
    super();
    this.database = database;
    this.clock = clock;
  }

  public async findCredentials(userId: string): Promise<StoredCredentials | null> {
    const { data, error } = await this.database.client
      .from('provider_credentials')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', PROVIDER)
      .is('archived_at', null)
      .maybeSingle();
    if (error) throw toDomainException(error, CREDENTIALS);
    return data ? this.toCredentials(data) : null;
  }

  public async saveCredentials(
    userId: string,
    clientId: string,
    encryptedClientSecret: string,
    newId: string,
  ): Promise<StoredCredentials> {
    const at = this.clock.nowIso();
    const current = await this.findCredentials(userId);
    const query = current
      ? this.database.client
          .from('provider_credentials')
          .update({
            client_id: clientId,
            encrypted_client_secret: encryptedClientSecret,
            updated_at: at,
            updated_by: userId,
          })
          .eq('id', current.id)
      : this.database.client.from('provider_credentials').insert({
          id: newId,
          user_id: userId,
          provider: PROVIDER,
          client_id: clientId,
          encrypted_client_secret: encryptedClientSecret,
          created_at: at,
          created_by: userId,
          updated_at: at,
          updated_by: userId,
        });
    const { data, error } = await query.select('*').single();
    if (error) throw toDomainException(error, CREDENTIALS);
    return this.toCredentials(data);
  }

  public async listAllActiveConnections(): Promise<ConnectionRecord[]> {
    const { data, error } = await this.database.client
      .from('open_finance_connections')
      .select('*')
      .is('archived_at', null)
      .order('created_at');
    if (error) throw toDomainException(error, CONNECTION);
    return data.map((row) => this.toConnection(row));
  }

  public async listConnections(userId: string): Promise<ConnectionRecord[]> {
    const { data, error } = await this.database.client
      .from('open_finance_connections')
      .select('*')
      .eq('user_id', userId)
      .is('archived_at', null)
      .order('created_at');
    if (error) throw toDomainException(error, CONNECTION);
    const lastRuns = await this.lastRuns(data.map((row) => row.id));
    return data.map((row) => this.toConnection(row, lastRuns.get(row.id) ?? null));
  }

  public async findConnection(id: string): Promise<ConnectionRecord | null> {
    const { data, error } = await this.database.client
      .from('open_finance_connections')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, CONNECTION);
    return data ? this.toConnection(data) : null;
  }

  public async createConnection(
    data: NewConnectionData,
    actorId: string,
  ): Promise<ConnectionRecord> {
    const at = this.clock.nowIso();
    const { data: created, error } = await this.database.client
      .from('open_finance_connections')
      .insert({
        id: data.id,
        user_id: data.userId,
        provider: PROVIDER,
        external_item_id: data.externalItemId,
        institution_id: data.institutionId,
        status: data.status,
        consent_expires_at: data.consentExpiresAt,
        webhook_token: data.webhookToken,
        created_at: at,
        created_by: actorId,
        updated_at: at,
        updated_by: actorId,
      })
      .select('*')
      .single();
    if (error) throw toDomainException(error, CONNECTION);
    return this.toConnection(created);
  }

  public async updateConnection(
    id: string,
    changes: ConnectionChanges,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<ConnectionRecord | null> {
    const at = this.clock.nowIso();
    const { data, error } = await this.database.client
      .from('open_finance_connections')
      .update({
        ...(changes.externalItemId !== undefined && { external_item_id: changes.externalItemId }),
        ...(changes.institutionId !== undefined && { institution_id: changes.institutionId }),
        ...(changes.status !== undefined && { status: changes.status }),
        ...(changes.consentExpiresAt !== undefined && {
          consent_expires_at: changes.consentExpiresAt,
        }),
        ...(changes.lastError !== undefined && { last_error: changes.lastError }),
        ...(changes.archivedAt !== undefined && {
          archived_at: changes.archivedAt?.toISOString() ?? null,
        }),
        updated_at: at,
        updated_by: actorId,
      })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('*')
      .maybeSingle();
    if (error) throw toDomainException(error, CONNECTION);
    return data ? this.toConnection(data) : null;
  }

  public async recordSyncState(
    id: string,
    changes: ConnectionChanges,
    actorId: string,
  ): Promise<void> {
    const { error } = await this.database.client
      .from('open_finance_connections')
      .update({
        ...(changes.status !== undefined && { status: changes.status }),
        ...(changes.consentExpiresAt !== undefined && {
          consent_expires_at: changes.consentExpiresAt,
        }),
        ...(changes.lastError !== undefined && { last_error: changes.lastError }),
        ...(changes.lastSyncedAt !== undefined && {
          last_synced_at: changes.lastSyncedAt.toISOString(),
        }),
        updated_at: this.clock.nowIso(),
        updated_by: actorId,
      })
      .eq('id', id);
    if (error) throw toDomainException(error, CONNECTION);
  }

  public async startSyncRun(id: string, connectionId: string): Promise<void> {
    const { error } = await this.database.client
      .from('sync_runs')
      .insert({ id, connection_id: connectionId, started_at: this.clock.nowIso() });
    if (error) throw toDomainException(error, SYNC_RUN);
  }

  public async finishSyncRun(id: string, result: FinishedSyncRun): Promise<SyncRunSummary> {
    const { data, error } = await this.database.client
      .from('sync_runs')
      .update({
        status: result.status,
        finished_at: this.clock.nowIso(),
        error: result.error?.slice(0, 500) ?? null,
        counts: {
          inserted: result.inserted,
          updated: result.updated,
          canceled: result.canceled,
          divergences: result.divergences,
        } as unknown as { [key: string]: Json },
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw toDomainException(error, SYNC_RUN);
    return this.toSyncRun(data);
  }

  public async installmentTemplate(
    accountId: string,
    purchaseDate: string,
    installmentCount: number,
    amountCents: number,
  ): Promise<InstallmentTemplateItem[] | null> {
    const { data, error } = await this.database.client
      .from('transactions')
      .select(
        'id, transaction_items(subcategory_id, amount_cents, created_at, split_shares(person_id, expected_amount_cents))',
      )
      .eq('account_id', accountId)
      .eq('purchase_date', purchaseDate)
      .eq('installment_count', installmentCount)
      .eq('amount_cents', amountCents)
      .eq('review_status', 'reviewed')
      .eq('type', 'expense')
      .is('archived_at', null)
      .neq('bank_status', 'canceled')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw toDomainException(error, TRANSACTIONS);
    if (!data || data.transaction_items.length === 0) return null;
    return [...data.transaction_items]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((item) => ({
        subcategoryId: item.subcategory_id,
        amountCents: item.amount_cents,
        shares: item.split_shares.map((share) => ({
          personId: share.person_id,
          expectedAmountCents: share.expected_amount_cents,
        })),
      }));
  }

  public async importState(
    accountId: string,
  ): Promise<{ hasImported: boolean; oldestPendingDate: string | null }> {
    const imported = this.database.client
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', accountId)
      .eq('source', 'open_finance');
    const oldestPending = this.database.client
      .from('transactions')
      .select('transaction_date')
      .eq('account_id', accountId)
      .eq('source', 'open_finance')
      .eq('bank_status', 'pending')
      .order('transaction_date')
      .limit(1)
      .maybeSingle();
    const [count, pending] = await Promise.all([imported, oldestPending]);
    if (count.error) throw toDomainException(count.error, TRANSACTIONS);
    if (pending.error) throw toDomainException(pending.error, TRANSACTIONS);
    return {
      hasImported: (count.count ?? 0) > 0,
      oldestPendingDate: pending.data?.transaction_date ?? null,
    };
  }

  public async upsertCardBills(
    accountId: string,
    rows: readonly CardBillRow[],
    audit: AuditStamp,
  ): Promise<number> {
    if (rows.length === 0) return 0;
    const { data, error } = await this.database.client.rpc('upsert_card_bills', {
      p_account_id: accountId,
      p_rows: rows as unknown as Json,
      p_audit: { at: audit.at, by: audit.by },
    });
    if (error) throw toDomainException(error, TRANSACTIONS);
    return data;
  }

  public async moveOpeningBalance(
    accountId: string,
    oldDate: string,
    newDate: string,
    audit: AuditStamp,
  ): Promise<number | null> {
    const { data, error } = await this.database.client.rpc('move_opening_balance', {
      p_account_id: accountId,
      p_old_date: oldDate,
      p_new_date: newDate,
      p_audit: { at: audit.at, by: audit.by },
    });
    if (error) throw toDomainException(error, TRANSACTIONS);
    return data as number | null;
  }

  public async upsertTransactions(
    accountId: string,
    rows: readonly ImportedTransactionRow[],
    windowStart: string,
    audit: AuditStamp,
  ): Promise<UpsertCounts> {
    const { data, error } = await this.database.client.rpc('upsert_open_finance_transactions', {
      p_account_id: accountId,
      p_rows: rows as unknown as Json,
      p_window_start: windowStart,
      p_audit: { at: audit.at, by: audit.by },
    });
    if (error) throw toDomainException(error, TRANSACTIONS);
    const counts = data as unknown as UpsertCounts;
    return { inserted: counts.inserted, updated: counts.updated, canceled: counts.canceled };
  }

  /** Última execução de cada conexão. */
  private async lastRuns(connectionIds: readonly string[]): Promise<Map<string, SyncRunSummary>> {
    const runs = new Map<string, SyncRunSummary>();
    if (connectionIds.length === 0) return runs;
    const { data, error } = await this.database.client
      .from('sync_runs')
      .select('*')
      .in('connection_id', [...connectionIds])
      .order('started_at', { ascending: false })
      .limit(connectionIds.length * 5);
    if (error) throw toDomainException(error, SYNC_RUN);
    for (const row of data) {
      if (!runs.has(row.connection_id)) runs.set(row.connection_id, this.toSyncRun(row));
    }
    return runs;
  }

  private toSyncRun(row: Tables<'sync_runs'>): SyncRunSummary {
    const counts = (row.counts ?? {}) as {
      inserted?: number;
      updated?: number;
      canceled?: number;
      divergences?: BalanceDivergence[];
    };
    return {
      id: row.id,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      status: row.status as SyncStatus,
      inserted: counts.inserted ?? 0,
      updated: counts.updated ?? 0,
      canceled: counts.canceled ?? 0,
      divergences: counts.divergences ?? [],
      error: row.error,
    };
  }

  private toCredentials(row: Tables<'provider_credentials'>): StoredCredentials {
    return {
      id: row.id,
      clientId: row.client_id,
      encryptedClientSecret: row.encrypted_client_secret,
      updatedAt: row.updated_at,
    };
  }

  private toConnection(
    row: Tables<'open_finance_connections'>,
    lastRun: SyncRunSummary | null = null,
  ): ConnectionRecord {
    return {
      connection: {
        id: row.id,
        externalItemId: row.external_item_id,
        institutionId: row.institution_id,
        status: row.status as ConnectionStatus,
        consentExpiresAt: row.consent_expires_at,
        lastSyncedAt: row.last_synced_at,
        lastError: row.last_error,
        lastRun,
        updatedAt: row.updated_at,
      },
      userId: row.user_id,
      archivedAt: row.archived_at,
    };
  }
}
