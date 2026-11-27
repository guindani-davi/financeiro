import { Injectable } from '@nestjs/common';
import { PrivateItemOnSharedAccountException } from '../../exceptions/private-item-on-shared-account/private-item-on-shared-account.exception.js';
import { SubcategoryKindMismatchException } from '../../exceptions/subcategory-kind-mismatch/subcategory-kind-mismatch.exception.js';
import { SplitSharesInvalidException } from '../../exceptions/split-shares-invalid/split-shares-invalid.exception.js';
import { TransactionItemsNotAllowedException } from '../../exceptions/transaction-items-not-allowed/transaction-items-not-allowed.exception.js';
import { TransactionItemsSumMismatchException } from '../../exceptions/transaction-items-sum-mismatch/transaction-items-sum-mismatch.exception.js';
import { RefundLinksInvalidException } from '../../../refunds/exceptions/refund-links-invalid/refund-links-invalid.exception.js';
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
  type RefundLinkedIds,
  type TransactionFilters,
  type TransactionPage,
  ITransactionsRepository,
} from '../i.transactions.repository.js';

const LABELS: EntityLabels = { definite: 'a transação', indefinite: 'uma transação' };

/** Chaves `P0001` dos triggers de integridade (04, 14.4). */
const FUNCTION_ERRORS = {
  TRANSACTION_ITEMS_SUM_MISMATCH: () => new TransactionItemsSumMismatchException(),
  TRANSACTION_ITEMS_NOT_ALLOWED: () => new TransactionItemsNotAllowedException(),
  SPLIT_SHARES_INVALID: () => new SplitSharesInvalidException(),
  REFUND_LINKS_INVALID: () => new RefundLinksInvalidException(),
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
        '*, accounts!inner(owner_id), transaction_items(id, subcategory_id, amount_cents, notes, subcategories!inner(is_private), split_shares(id, person_id, expected_amount_cents, created_at))',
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
          shares: [...item.split_shares]
            .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
            .map((share) => ({
              id: share.id,
              person_id: share.person_id,
              expected_amount_cents: share.expected_amount_cents,
            })),
        })),
    });
  }

  public async installmentSiblingIds(id: string): Promise<string[]> {
    const { data: self, error: selfError } = await this.database.client
      .from('transactions')
      .select('account_id, purchase_date, installment_count, amount_cents')
      .eq('id', id)
      .maybeSingle();
    if (selfError) throw toDomainException(selfError, LABELS);
    if (!self?.purchase_date || !self.installment_count) return [];
    const { data, error } = await this.database.client
      .from('transactions')
      .select('id')
      .eq('account_id', self.account_id)
      .eq('purchase_date', self.purchase_date)
      .eq('installment_count', self.installment_count)
      .eq('amount_cents', self.amount_cents)
      .neq('id', id)
      .neq('bank_status', 'canceled')
      .is('archived_at', null);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => row.id);
  }

  public async refundLinkedIds(
    id: string,
    itemIds: readonly string[],
    shareIds: readonly string[],
  ): Promise<RefundLinkedIds> {
    const none = Promise.resolve({ data: [], error: null });
    const [asRefund, asItems, shareLinks, writeOffs] = await Promise.all([
      this.database.client
        .from('refund_links')
        .select('id', { count: 'exact', head: true })
        .eq('refund_transaction_id', id),
      itemIds.length === 0
        ? none
        : this.database.client
            .from('refund_links')
            .select('transaction_item_id')
            .in('transaction_item_id', [...itemIds]),
      shareIds.length === 0
        ? none
        : this.database.client
            .from('refund_links')
            .select('split_share_id')
            .in('split_share_id', [...shareIds]),
      shareIds.length === 0
        ? none
        : this.database.client
            .from('refund_write_offs')
            .select('split_share_id')
            .in('split_share_id', [...shareIds]),
    ]);
    for (const result of [asRefund, asItems, shareLinks, writeOffs]) {
      if (result.error) throw toDomainException(result.error, LABELS);
    }
    const ids = (values: readonly (string | null)[]) => [
      ...new Set(values.filter((value): value is string => value !== null)),
    ];
    return {
      hasRefundLinks: (asRefund.count ?? 0) > 0,
      linkedItemIds: ids(
        (asItems.data as { transaction_item_id: string | null }[]).map(
          (row) => row.transaction_item_id,
        ),
      ),
      settledShareIds: ids([
        ...(shareLinks.data as { split_share_id: string | null }[]).map(
          (row) => row.split_share_id,
        ),
        ...(writeOffs.data as { split_share_id: string }[]).map((row) => row.split_share_id),
      ]),
    };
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
