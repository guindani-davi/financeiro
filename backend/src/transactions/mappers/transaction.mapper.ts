import { Transaction, TransactionItem, type TransactionType } from '@financeiro/shared';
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
  readonly bill_month?: string | null;
  readonly amount_cents: number;
  readonly type: string;
  readonly description: string;
  readonly transfer_id: string | null;
  readonly archived_at: string | null;
  readonly updated_at: string;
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
  /** Cartão: a fatura. O banco tira a competência dela (pela escolha do dono do cartão). */
  readonly billMonth: string | null;
  /** Já com o sinal. */
  readonly amountCents: number;
  readonly description: string;
  readonly items: readonly TransactionItemData[];
  /** Parcela de uma compra parcelada no cartão (só na criação; a edição não muda). */
  readonly installment?: {
    readonly number: number;
    readonly count: number;
    /** `AAAA-MM-DD`. */
    readonly purchaseDate: string;
    /** O mesmo em todas as parcelas da compra (o id da primeira). */
    readonly groupId: string;
  };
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
        row.installment_number,
        row.installment_count,
        row.bill_month ?? null,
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

  /** Linha nova. */
  public toInsert(data: TransactionData, audit: AuditStamp): TablesInsert<'transactions'> {
    return {
      ...this.toColumns(data),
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
      bill_month: data.billMonth,
      amount_cents: data.amountCents,
      description: data.description,
      ...(data.installment && {
        installment_number: data.installment.number,
        installment_count: data.installment.count,
        purchase_date: data.installment.purchaseDate,
        installment_group_id: data.installment.groupId,
      }),
    };
  }
}
