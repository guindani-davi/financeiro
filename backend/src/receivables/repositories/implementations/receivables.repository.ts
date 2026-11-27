import type { CreateWriteOffBody, PersonRefundEntry, RefundWriteOff } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { RefundWriteOffInvalidException } from '../../exceptions/refund-write-off-invalid/refund-write-off-invalid.exception.js';
import { IReceivablesRepository, type ReceivableRow } from '../i.receivables.repository.js';

const LABELS: EntityLabels = { definite: 'a baixa', indefinite: 'uma baixa' };

const FUNCTION_ERRORS = {
  REFUND_WRITE_OFF_INVALID: () => new RefundWriteOffInvalidException(),
};

interface ItemLabelRow {
  subcategories: { name: string } | null;
  transactions: { description: string; transaction_date: string } | null;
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

const ITEM = 'transaction_items(subcategories(name), transactions(description, transaction_date))';

@Injectable()
export class ReceivablesRepository extends IReceivablesRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async receivables(): Promise<ReceivableRow[]> {
    const { data, error } = await this.database.client.rpc('get_receivables');
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      personId: row.person_id,
      expectedAmountCents: row.expected_amount_cents,
      receivedAmountCents: row.received_amount_cents,
      writtenOffAmountCents: row.written_off_amount_cents,
      creditAmountCents: row.credit_amount_cents,
    }));
  }

  public async writeOffs(personId: string): Promise<RefundWriteOff[]> {
    const { data, error } = await this.database.client
      .from('refund_write_offs')
      .select(
        `id, split_share_id, amount_cents, subcategory_id, reference_month, reason, created_at, updated_at,
         subcategories(name, categories(name)),
         split_shares!inner(person_id, ${ITEM})`,
      )
      .eq('split_shares.person_id', personId)
      .is('archived_at', null);
    if (error) throw toDomainException(error, LABELS);
    const rows = data as unknown as {
      id: string;
      split_share_id: string;
      amount_cents: number;
      subcategory_id: string;
      reference_month: string;
      reason: string | null;
      created_at: string;
      updated_at: string;
      subcategories: { name: string; categories: { name: string } | null } | null;
      split_shares: { transaction_items: ItemLabelRow | null };
    }[];
    return rows
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((row) => ({
        id: row.id,
        splitShareId: row.split_share_id,
        amountCents: row.amount_cents,
        subcategoryId: row.subcategory_id,
        subcategoryLabel: `${row.subcategories?.categories?.name ?? 'Despesa'} › ${row.subcategories?.name ?? ''}`,
        referenceMonth: row.reference_month,
        reason: row.reason,
        shareLabel: itemLabel(row.split_shares.transaction_items),
        updatedAt: row.updated_at,
      }));
  }

  public async refunds(personId: string): Promise<PersonRefundEntry[]> {
    const refund =
      'transactions!inner(id, description, transaction_date, archived_at, bank_status)';
    const [shares, credits] = await Promise.all([
      this.database.client
        .from('refund_links')
        .select(`amount_cents, ${refund}, split_shares!inner(person_id, ${ITEM})`)
        .eq('kind', 'share')
        .eq('split_shares.person_id', personId)
        .is('transactions.archived_at', null)
        .neq('transactions.bank_status', 'canceled'),
      this.database.client
        .from('refund_links')
        .select(`amount_cents, ${refund}`)
        .eq('kind', 'credit')
        .eq('person_id', personId)
        .is('transactions.archived_at', null)
        .neq('transactions.bank_status', 'canceled'),
    ]);
    if (shares.error) throw toDomainException(shares.error, LABELS);
    if (credits.error) throw toDomainException(credits.error, LABELS);
    type Row = {
      amount_cents: number;
      transactions: { id: string; description: string; transaction_date: string };
      split_shares?: { transaction_items: ItemLabelRow | null };
    };
    const entry = (row: Row, label: string): PersonRefundEntry => ({
      refundId: row.transactions.id,
      transactionDate: row.transactions.transaction_date,
      description: row.transactions.description,
      amountCents: row.amount_cents,
      label,
    });
    return [
      ...(shares.data as unknown as Row[]).map((row) =>
        entry(row, `Parte: ${itemLabel(row.split_shares?.transaction_items ?? null)}`),
      ),
      ...(credits.data as unknown as Row[]).map((row) => entry(row, 'Crédito')),
    ].sort(
      (a, b) =>
        b.transactionDate.localeCompare(a.transactionDate) || a.refundId.localeCompare(b.refundId),
    );
  }

  public async createWriteOff(
    id: string,
    body: CreateWriteOffBody,
    audit: AuditStamp,
  ): Promise<void> {
    const { error } = await this.database.client.from('refund_write_offs').insert({
      id,
      split_share_id: body.splitShareId,
      amount_cents: body.amountCents,
      subcategory_id: body.subcategoryId,
      reference_month: body.referenceMonth,
      reason: body.reason,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    });
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
  }

  public async archiveWriteOff(
    id: string,
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean> {
    const { data, error } = await this.database.client
      .from('refund_write_offs')
      .update({ archived_at: audit.at, updated_at: audit.at, updated_by: audit.by })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .is('archived_at', null)
      .select('id');
    if (error) throw toDomainException(error, LABELS);
    return data.length > 0;
  }
}
