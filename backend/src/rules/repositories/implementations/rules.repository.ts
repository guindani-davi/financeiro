import type {
  CategoryKind,
  ReviewTransactionType,
  RuleDirection,
  TransactionType,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Json, Tables, TablesInsert } from '../../../database/types.js';
import {
  type InboxCandidateRow,
  IRulesRepository,
  type RuleCommitmentInfo,
  type RuleData,
  type StoredRule,
} from '../i.rules.repository.js';

const LABELS: EntityLabels = { definite: 'a regra', indefinite: 'uma regra' };
const TRANSACTIONS: EntityLabels = { definite: 'a transação', indefinite: 'uma transação' };

@Injectable()
export class RulesRepository extends IRulesRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async list(): Promise<StoredRule[]> {
    const { data, error } = await this.database.client
      .from('rules')
      .select('*')
      .is('archived_at', null)
      .order('priority')
      .order('created_at');
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => this.toStored(row));
  }

  public async findCommitments(ids: readonly string[]): Promise<RuleCommitmentInfo[]> {
    const { data, error } = await this.database.client
      .from('commitments')
      .select('id, kind, subcategory_id, archived_at')
      .in('id', [...ids]);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      id: row.id,
      kind: row.kind as CategoryKind,
      subcategoryId: row.subcategory_id,
      isActive: row.archived_at === null,
    }));
  }

  public async findById(id: string): Promise<StoredRule | null> {
    const { data, error } = await this.database.client
      .from('rules')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data ? this.toStored(data) : null;
  }

  public async create(id: string, data: RuleData, audit: AuditStamp): Promise<StoredRule> {
    const { data: created, error } = await this.database.client
      .from('rules')
      .insert({
        id,
        ...this.toColumns(data),
        created_at: audit.at,
        created_by: audit.by,
        updated_at: audit.at,
        updated_by: audit.by,
      })
      .select('*')
      .single();
    if (error) throw toDomainException(error, LABELS);
    return this.toStored(created);
  }

  public async update(
    id: string,
    data: RuleData & { readonly archived: boolean },
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<StoredRule | null> {
    const { data: updated, error } = await this.database.client
      .from('rules')
      .update({
        ...this.toColumns(data),
        archived_at: data.archived ? audit.at : null,
        updated_at: audit.at,
        updated_by: audit.by,
      })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('*')
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return updated ? this.toStored(updated) : null;
  }

  public async inboxCandidates(userId: string): Promise<InboxCandidateRow[]> {
    const { data, error } = await this.database.client
      .from('transactions')
      .select(
        'id, account_id, amount_cents, original_description, provider_category, counterparty, type, updated_at, accounts!inner(owner_id), transaction_items(id)',
      )
      .eq('source', 'open_finance')
      .eq('review_status', 'pending')
      .neq('bank_status', 'canceled')
      .is('archived_at', null)
      .eq('accounts.owner_id', userId)
      .order('transaction_date', { ascending: false })
      .limit(500);
    if (error) throw toDomainException(error, TRANSACTIONS);
    return data
      .filter((row) => row.transaction_items.length === 0)
      .map((row) => {
        const counterparty = row.counterparty as { document?: string | null } | null;
        return {
          id: row.id,
          accountId: row.account_id,
          accountOwnerId: row.accounts.owner_id,
          amountCents: row.amount_cents,
          description: row.original_description,
          providerCategory: row.provider_category,
          counterpartyDocument: counterparty?.document ?? null,
          type: row.type as TransactionType,
          updatedAt: row.updated_at,
        };
      });
  }

  public async classify(
    transactionId: string,
    type: TransactionType,
    items: readonly { id: string; subcategory_id: string; amount_cents: number }[],
    reviewed: boolean,
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean> {
    const { data, error } = await this.database.client.rpc('classify_imported_transaction', {
      p_id: transactionId,
      p_type: type,
      p_items: items as unknown as Json,
      p_review_status: reviewed ? 'reviewed' : 'pending',
      p_expected_updated_at: expectedUpdatedAt,
      p_audit: { at: audit.at, by: audit.by },
    });
    if (error) throw toDomainException(error, TRANSACTIONS);
    return data === true;
  }

  private toColumns(
    data: RuleData,
  ): Omit<TablesInsert<'rules'>, 'id' | 'created_at' | 'created_by' | 'updated_at' | 'updated_by'> {
    const c = data.conditions;
    return {
      owner_id: data.ownerId,
      name: data.name,
      priority: data.priority,
      is_active: data.isActive,
      account_id: c.accountId,
      description_contains: c.descriptionContains,
      provider_category: c.providerCategory,
      counterparty_document: c.counterpartyDocument,
      direction: c.direction,
      min_amount_cents: c.minAmountCents,
      max_amount_cents: c.maxAmountCents,
      action_type: data.actions.type,
      action_subcategory_id: data.actions.subcategoryId,
      mark_reviewed: data.actions.markReviewed,
      action_commitment_id: data.actions.commitmentId,
    };
  }

  private toStored(row: Tables<'rules'>): StoredRule {
    return {
      rule: {
        id: row.id,
        ownerId: row.owner_id,
        name: row.name,
        priority: row.priority,
        isActive: row.is_active,
        conditions: {
          accountId: row.account_id,
          descriptionContains: row.description_contains,
          providerCategory: row.provider_category,
          counterpartyDocument: row.counterparty_document,
          direction: row.direction as RuleDirection | null,
          minAmountCents: row.min_amount_cents,
          maxAmountCents: row.max_amount_cents,
        },
        actions: {
          type: row.action_type as ReviewTransactionType | null,
          subcategoryId: row.action_subcategory_id,
          markReviewed: row.mark_reviewed,
          commitmentId: row.action_commitment_id,
        },
        updatedAt: row.updated_at,
      },
      archivedAt: row.archived_at,
    };
  }
}
