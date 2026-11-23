import { Injectable } from '@nestjs/common';
import { PrivateItemOnSharedAccountException } from '../../exceptions/private-item-on-shared-account/private-item-on-shared-account.exception.js';
import { SubcategoryKindMismatchException } from '../../exceptions/subcategory-kind-mismatch/subcategory-kind-mismatch.exception.js';
import { TransactionItemsNotAllowedException } from '../../exceptions/transaction-items-not-allowed/transaction-items-not-allowed.exception.js';
import { TransactionItemsSumMismatchException } from '../../exceptions/transaction-items-sum-mismatch/transaction-items-sum-mismatch.exception.js';
import { IClock } from '../../../clock/i.clock.js';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Json } from '../../../database/types.js';
import {
  type TransactionData,
  TransactionMapper,
  type TransactionRow,
} from '../../mappers/transaction.mapper.js';
import type { TransactionRecord } from '../../models/transaction-record.js';
import {
  type TransactionFilters,
  type TransactionPage,
  ITransactionsRepository,
} from '../i.transactions.repository.js';

const LABELS: EntityLabels = { definite: 'a transação', indefinite: 'uma transação' };

/** Chaves `P0001` dos triggers de integridade (04, 14.4). */
const FUNCTION_ERRORS = {
  TRANSACTION_ITEMS_SUM_MISMATCH: () => new TransactionItemsSumMismatchException(),
  TRANSACTION_ITEMS_NOT_ALLOWED: () => new TransactionItemsNotAllowedException(),
  SUBCATEGORY_KIND_MISMATCH: () => new SubcategoryKindMismatchException(),
  PRIVATE_ITEM_ON_SHARED_ACCOUNT: () => new PrivateItemOnSharedAccountException(),
};

interface ListResult {
  readonly total: number;
  readonly items: TransactionRow[];
}

@Injectable()
export class TransactionsRepository extends ITransactionsRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;
  private readonly mapper: TransactionMapper;

  public constructor(database: IDatabaseClient, clock: IClock, mapper: TransactionMapper) {
    super();
    this.database = database;
    this.clock = clock;
    this.mapper = mapper;
  }

  public async list(
    filters: TransactionFilters,
    viewerId: string,
    page: number,
    limit: number,
  ): Promise<TransactionPage> {
    const { data, error } = await this.database.client.rpc('list_transactions', {
      p_viewer_id: viewerId,
      p_filters: { ...filters } as Json,
      p_page: page,
      p_limit: limit,
    });
    if (error) throw toDomainException(error, LABELS);
    const result = data as unknown as ListResult;
    return { total: result.total, records: result.items.map((row) => this.mapper.toRecord(row)) };
  }

  public async findById(id: string): Promise<TransactionRecord | null> {
    const { data, error } = await this.database.client
      .from('transactions')
      .select(
        '*, accounts!inner(owner_id), transaction_items(id, subcategory_id, amount_cents, notes, subcategories!inner(is_private))',
      )
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    if (!data) return null;

    const { accounts, transaction_items: items, ...transaction } = data;
    return this.mapper.toRecord({
      ...transaction,
      account_owner_id: accounts.owner_id,
      items: [...items]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((item) => ({
          id: item.id,
          subcategory_id: item.subcategory_id,
          amount_cents: item.amount_cents,
          notes: item.notes,
          is_private: item.subcategories.is_private,
        })),
    });
  }

  public async create(data: TransactionData, actorId: string): Promise<void> {
    const audit = this.stamp(actorId);
    const { error } = await this.database.client.rpc('create_transaction_with_items', {
      p_transaction: this.mapper.toInsert(data, audit) as Json,
      p_items: this.mapper.toItemInserts(data, audit) as Json,
    });
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
  }

  public async update(
    data: TransactionData,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<boolean> {
    const audit = this.stamp(actorId);
    const { data: updated, error } = await this.database.client.rpc(
      'update_transaction_with_items',
      {
        p_transaction: this.mapper.toUpdate(data, audit) as Json,
        p_items: this.mapper.toItemInserts(data, audit) as Json,
        p_expected_updated_at: expectedUpdatedAt,
      },
    );
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
    return updated;
  }

  public async archive(id: string, expectedUpdatedAt: string, actorId: string): Promise<boolean> {
    const audit = this.stamp(actorId);
    const { data, error } = await this.database.client
      .from('transactions')
      .update({ archived_at: audit.at, updated_at: audit.at, updated_by: audit.by })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .is('archived_at', null)
      .select('id');
    if (error) throw toDomainException(error, LABELS);
    return data.length > 0;
  }

  private stamp(actorId: string): AuditStamp {
    return { at: this.clock.nowIso(), by: actorId };
  }
}
