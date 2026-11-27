import {
  type OpenShare,
  type RefundLink,
  type RefundLinkBody,
  RefundLinkKind,
  type RefundPurchaseItem,
  type RefundSuggestionKind,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Json } from '../../../database/types.js';
import { RefundLinksInvalidException } from '../../exceptions/refund-links-invalid/refund-links-invalid.exception.js';
import {
  type CreditRefund,
  IRefundsRepository,
  type RefundSuggestionRef,
} from '../i.refunds.repository.js';

const LABELS: EntityLabels = { definite: 'o reembolso', indefinite: 'um reembolso' };

const FUNCTION_ERRORS = {
  REFUND_LINKS_INVALID: () => new RefundLinksInvalidException(),
};

const LINK_COLUMNS = `id, kind, amount_cents, split_share_id, transaction_item_id, person_id,
  income_subcategory_id, created_at,
  split_shares(people(name), transaction_items(subcategories(name), transactions(description, transaction_date))),
  transaction_items(subcategories(name), transactions(description, transaction_date)),
  people(name),
  subcategories(name, categories(name))`;

interface ItemLabelRow {
  subcategories: { name: string } | null;
  transactions: { description: string; transaction_date: string } | null;
}

interface LinkRow {
  id: string;
  kind: RefundLinkKind;
  amount_cents: number;
  split_share_id: string | null;
  transaction_item_id: string | null;
  person_id: string | null;
  income_subcategory_id: string | null;
  created_at: string;
  split_shares: { people: { name: string } | null; transaction_items: ItemLabelRow | null } | null;
  transaction_items: ItemLabelRow | null;
  people: { name: string } | null;
  subcategories: { name: string; categories: { name: string } | null } | null;
}

/** `AAAA-MM-DD` → `DD/MM/AAAA`. */
function brDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

function itemLabel(item: ItemLabelRow | null): string {
  const subcategory = item?.subcategories?.name ?? 'Item';
  const transaction = item?.transactions;
  return transaction
    ? `${subcategory} · ${transaction.description} (${brDate(transaction.transaction_date)})`
    : subcategory;
}

function linkLabel(row: LinkRow): string {
  switch (row.kind) {
    case RefundLinkKind.SHARE:
      return `${row.split_shares?.people?.name ?? 'Pessoa'} · ${itemLabel(row.split_shares?.transaction_items ?? null)}`;
    case RefundLinkKind.ITEM:
      return itemLabel(row.transaction_items);
    case RefundLinkKind.CREDIT:
      return `Crédito de ${row.people?.name ?? 'pessoa'}`;
    case RefundLinkKind.INCOME:
      return `${row.subcategories?.categories?.name ?? 'Receita'} › ${row.subcategories?.name ?? ''}`;
  }
}

@Injectable()
export class RefundsRepository extends IRefundsRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async findLinks(refundId: string): Promise<RefundLink[]> {
    const { data, error } = await this.database.client
      .from('refund_links')
      .select(LINK_COLUMNS)
      .eq('refund_transaction_id', refundId);
    if (error) throw toDomainException(error, LABELS);
    return (data as unknown as LinkRow[])
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
      .map((row) => ({
        id: row.id,
        kind: row.kind,
        amountCents: row.amount_cents,
        splitShareId: row.split_share_id,
        transactionItemId: row.transaction_item_id,
        personId: row.person_id,
        incomeSubcategoryId: row.income_subcategory_id,
        label: linkLabel(row),
      }));
  }

  public async saveLinks(
    refundId: string,
    links: readonly (RefundLinkBody & { id: string })[],
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean> {
    const { data, error } = await this.database.client.rpc('save_refund_links', {
      p_refund_id: refundId,
      p_links: links.map((link) => ({
        id: link.id,
        kind: link.kind,
        amount_cents: link.amountCents,
        split_share_id: link.splitShareId,
        transaction_item_id: link.transactionItemId,
        person_id: link.personId,
        income_subcategory_id: link.incomeSubcategoryId,
      })) as Json,
      p_expected_updated_at: expectedUpdatedAt,
      p_audit: { at: audit.at, by: audit.by },
    });
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
    return data === true;
  }

  public async openShares(personId: string | null): Promise<OpenShare[]> {
    const { data, error } = await this.database.client.rpc('get_open_shares', {
      p_person_id: personId as string,
    });
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      splitShareId: row.split_share_id,
      personId: row.person_id,
      transactionId: row.transaction_id,
      transactionItemId: row.transaction_item_id,
      subcategoryId: row.subcategory_id,
      transactionDate: row.transaction_date,
      description: row.description,
      subcategoryName: row.subcategory_name,
      expectedAmountCents: row.expected_amount_cents,
      receivedAmountCents: row.received_amount_cents,
      writtenOffAmountCents: row.written_off_amount_cents,
    }));
  }

  public async creditRefunds(personId: string): Promise<CreditRefund[]> {
    const { data, error } = await this.database.client
      .from('refund_links')
      .select('amount_cents, transactions!inner(id, transaction_date, archived_at, bank_status)')
      .eq('kind', RefundLinkKind.CREDIT)
      .eq('person_id', personId)
      .is('transactions.archived_at', null)
      .neq('transactions.bank_status', 'canceled');
    if (error) throw toDomainException(error, LABELS);
    return data
      .map((row) => ({
        refundId: row.transactions.id,
        transactionDate: row.transactions.transaction_date,
        amountCents: row.amount_cents,
      }))
      .sort(
        (a, b) =>
          a.transactionDate.localeCompare(b.transactionDate) ||
          a.refundId.localeCompare(b.refundId),
      );
  }

  public async purchaseItems(viewerId: string, refundId: string): Promise<RefundPurchaseItem[]> {
    const { data, error } = await this.database.client.rpc('find_refund_purchases', {
      p_viewer_id: viewerId,
      p_refund_id: refundId,
    });
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      transactionId: row.transaction_id,
      transactionItemId: row.transaction_item_id,
      transactionDate: row.transaction_date,
      description: row.description,
      subcategoryName: row.subcategory_name,
      transactionAmountCents: row.transaction_amount_cents,
      coupleAmountCents: row.couple_amount_cents,
      refundedAmountCents: row.refunded_amount_cents,
    }));
  }

  public async suggestions(viewerId: string): Promise<RefundSuggestionRef[]> {
    const { data, error } = await this.database.client.rpc('find_refund_suggestions', {
      p_viewer_id: viewerId,
    });
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      kind: row.kind as RefundSuggestionKind,
      refundId: row.refund_id,
      targetKey: row.target_key,
      personId: row.person_id,
      purchaseId: row.purchase_id,
    }));
  }

  public async dismiss(
    id: string,
    userId: string,
    refundId: string,
    targetKey: string,
    audit: AuditStamp,
  ): Promise<void> {
    const { error } = await this.database.client.from('refund_dismissals').upsert(
      {
        id,
        user_id: userId,
        refund_transaction_id: refundId,
        target_key: targetKey,
        dismissed_at: audit.at,
        created_at: audit.at,
        created_by: audit.by,
        updated_at: audit.at,
        updated_by: audit.by,
      },
      { onConflict: 'user_id,refund_transaction_id,target_key', ignoreDuplicates: true },
    );
    if (error) throw toDomainException(error, LABELS);
  }
}
