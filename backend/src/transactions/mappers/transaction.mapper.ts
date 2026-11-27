import {
  type BankStatus,
  type Counterparty,
  type ReviewStatus,
  Transaction,
  TransactionItem,
  type TransactionSource,
  type TransactionType,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../common/models/audit-stamp.js';
import type { TablesInsert } from '../../database/types.js';
import type { TransactionRecord } from '../models/transaction-record.js';

/** Linha de transação como `list_transactions` devolve (e como `findById` é normalizado). */
export interface TransactionRow {
  readonly id: string;
  readonly account_id: string;
  readonly transaction_date: string;
  readonly reference_month: string;
  readonly amount_cents: number;
  readonly type: string;
  readonly original_description: string;
  readonly description: string;
  readonly transfer_id: string | null;
  readonly archived_at: string | null;
  readonly updated_at: string;
  readonly source: string;
  readonly bank_status: string;
  readonly review_status: string;
  readonly provider_category: string | null;
  readonly counterparty: unknown;
  readonly installment_number: number | null;
  readonly installment_count: number | null;
  readonly account_owner_id: string | null;
  readonly items: readonly TransactionItemRow[];
}

export interface TransactionItemRow {
  readonly id: string;
  readonly subcategory_id: string;
  readonly amount_cents: number;
  readonly notes: string | null;
  readonly is_private: boolean;
  readonly shares?: readonly { id?: string; person_id: string; expected_amount_cents: number }[];
}

export interface TransactionData {
  readonly id: string;
  readonly accountId: string;
  readonly type: TransactionType;
  readonly transactionDate: string;
  readonly referenceMonth: string;
  /** Já com o sinal. */
  readonly amountCents: number;
  readonly description: string;
  readonly items: readonly TransactionItemData[];
}

export interface TransactionItemData {
  readonly id: string;
  readonly subcategoryId: string;
  readonly amountCents: number;
  readonly notes: string | null;
  /** Rateio (UC-41). */
  readonly shares: readonly ShareData[];
}

export interface ShareData {
  readonly id: string;
  readonly personId: string;
  readonly expectedAmountCents: number;
}

/** Item para as funções de gravação: as colunas do item e as partes (`shares`). */
export type ItemInsert = TablesInsert<'transaction_items'> & {
  shares: { id: string; person_id: string; expected_amount_cents: number }[];
};

@Injectable()
export class TransactionMapper {
  public toRecord(row: TransactionRow): TransactionRecord {
    return {
      transaction: new Transaction(
        row.id,
        row.account_id,
        row.type as TransactionType,
        row.transaction_date,
        row.reference_month,
        row.amount_cents,
        row.description,
        row.original_description,
        row.transfer_id,
        row.items.map(
          (item) =>
            new TransactionItem(
              item.id,
              item.subcategory_id,
              item.amount_cents,
              item.notes,
              item.is_private,
              (item.shares ?? []).map((share) => ({
                personId: share.person_id,
                expectedAmountCents: share.expected_amount_cents,
              })),
            ),
        ),
        row.updated_at,
        row.source as TransactionSource,
        row.bank_status as BankStatus,
        row.review_status as ReviewStatus,
        row.provider_category,
        (row.counterparty as Counterparty | null) ?? null,
        row.installment_number,
        row.installment_count,
      ),
      accountOwnerId: row.account_owner_id,
      archivedAt: row.archived_at,
      shareIds: new Map(
        row.items.flatMap((item) =>
          (item.shares ?? []).flatMap((share) =>
            share.id ? [[`${item.id}:${share.person_id}`, share.id] as const] : [],
          ),
        ),
      ),
    };
  }

  /** Linha nova. `original_description` nasce igual à descrição e não muda depois. */
  public toInsert(data: TransactionData, audit: AuditStamp): TablesInsert<'transactions'> {
    return {
      ...this.toColumns(data),
      original_description: data.description,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }

  /** Para `update_transaction_with_items`, que só lê as colunas editáveis e de auditoria. */
  public toUpdate(data: TransactionData, audit: AuditStamp): TablesInsert<'transactions'> {
    return this.toInsert(data, audit);
  }

  public toItemInserts(data: TransactionData, audit: AuditStamp): ItemInsert[] {
    return data.items.map((item) => ({
      id: item.id,
      transaction_id: data.id,
      subcategory_id: item.subcategoryId,
      amount_cents: item.amountCents,
      notes: item.notes,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
      shares: item.shares.map((share) => ({
        id: share.id,
        person_id: share.personId,
        expected_amount_cents: share.expectedAmountCents,
      })),
    }));
  }

  private toColumns(data: TransactionData) {
    return {
      id: data.id,
      account_id: data.accountId,
      type: data.type,
      transaction_date: data.transactionDate,
      reference_month: data.referenceMonth,
      amount_cents: data.amountCents,
      description: data.description,
    };
  }
}
