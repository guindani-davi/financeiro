import {
  AccountType,
  type CategoryKind,
  type Commitment,
  type CommitmentAmount,
  type CommitmentAmountType,
  type OccurrenceStatus,
  type PaymentMethod,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { PostgrestError } from '@supabase/supabase-js';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import { PostgresErrorCode } from '../../../database/enums/postgres-error-code.enum.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Tables } from '../../../database/types.js';
import { CommitmentSubcategoryInvalidException } from '../../exceptions/commitment-subcategory-invalid/commitment-subcategory-invalid.exception.js';
import { OccurrenceTransactionInvalidException } from '../../exceptions/occurrence-transaction-invalid/occurrence-transaction-invalid.exception.js';
import {
  type CommitmentData,
  type GenerationStamp,
  ICommitmentsRepository,
  type NewCommitmentData,
  type OccurrencePatch,
  type StoredOccurrence,
} from '../i.commitments.repository.js';

const LABELS: EntityLabels = { definite: 'o compromisso', indefinite: 'um compromisso ativo' };
const OCCURRENCES: EntityLabels = { definite: 'a ocorrência', indefinite: 'uma ocorrência' };
const TRANSACTIONS: EntityLabels = { definite: 'a transação', indefinite: 'uma transação' };

const FUNCTION_ERRORS = {
  COMMITMENT_SUBCATEGORY_INVALID: () => new CommitmentSubcategoryInvalidException(),
  OCCURRENCE_TRANSACTION_INVALID: () => new OccurrenceTransactionInvalidException(),
};

const COMMITMENT_COLUMNS = '*, commitment_amounts(valid_from, amount_cents)';
const OCCURRENCE_COLUMNS =
  '*, commitments!inner(name, kind, subcategory_id, amount_type, payer_id, is_essential)';

type CommitmentRow = Tables<'commitments'> & {
  commitment_amounts: { valid_from: string; amount_cents: number }[];
};
type OccurrenceRow = Tables<'commitment_occurrences'> & {
  commitments: Pick<
    Tables<'commitments'>,
    'name' | 'kind' | 'subcategory_id' | 'amount_type' | 'payer_id' | 'is_essential'
  >;
};

@Injectable()
export class CommitmentsRepository extends ICommitmentsRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async list(): Promise<Commitment[]> {
    const { data, error } = await this.database.client
      .from('commitments')
      .select(COMMITMENT_COLUMNS)
      .order('name');
    if (error) throw toDomainException(error, LABELS);
    return (data as CommitmentRow[]).map((row) => this.toCommitment(row));
  }

  public async findById(id: string): Promise<Commitment | null> {
    const { data, error } = await this.database.client
      .from('commitments')
      .select(COMMITMENT_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data ? this.toCommitment(data as CommitmentRow) : null;
  }

  public async create(
    id: string,
    data: NewCommitmentData,
    firstAmount: { readonly id: string; readonly amountCents: number } | null,
    audit: AuditStamp,
  ): Promise<void> {
    const { error } = await this.database.client.from('commitments').insert({
      id,
      ...this.toColumns(data),
      kind: data.kind,
      start_month: data.startMonth,
      ...this.created(audit),
    });
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
    if (firstAmount) {
      await this.upsertAmount(
        firstAmount.id,
        id,
        { validFrom: data.startMonth, amountCents: firstAmount.amountCents },
        audit,
      );
    }
  }

  public async update(
    id: string,
    data: CommitmentData & { readonly archived: boolean },
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean> {
    const current = await this.findById(id);
    const { data: updated, error } = await this.database.client
      .from('commitments')
      .update({
        ...this.toColumns(data),
        // Arquivar guarda a data; continuar arquivado não a muda.
        archived_at: data.archived ? (current?.archived ? undefined : audit.at) : null,
        ...this.updated(audit),
      })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('id')
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
    return updated !== null;
  }

  public async upsertAmount(
    id: string,
    commitmentId: string,
    amount: CommitmentAmount,
    audit: AuditStamp,
  ): Promise<void> {
    // Sem upsert: id e created_* não podem mudar (04, seção 6.3).
    const { data: updated, error: updateError } = await this.database.client
      .from('commitment_amounts')
      .update({ amount_cents: amount.amountCents, ...this.updated(audit) })
      .eq('commitment_id', commitmentId)
      .eq('valid_from', amount.validFrom)
      .select('id');
    if (updateError) throw toDomainException(updateError, LABELS);
    if (updated.length > 0) return;
    const { error } = await this.database.client.from('commitment_amounts').insert({
      id,
      commitment_id: commitmentId,
      valid_from: amount.validFrom,
      amount_cents: amount.amountCents,
      ...this.created(audit),
    });
    if (error) throw toDomainException(error, LABELS);
  }

  public async skipExpectedFrom(
    commitmentId: string,
    fromMonth: string,
    audit: AuditStamp,
  ): Promise<void> {
    const { error } = await this.database.client
      .from('commitment_occurrences')
      .update({ status: 'skipped', ...this.updated(audit) })
      .eq('commitment_id', commitmentId)
      .eq('status', 'expected')
      .gte('reference_month', fromMonth);
    if (error) throw toDomainException(error, OCCURRENCES);
  }

  public async findArchivedAt(commitmentId: string): Promise<string | null> {
    const { data, error } = await this.database.client
      .from('commitments')
      .select('archived_at')
      .eq('id', commitmentId)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data?.archived_at ?? null;
  }

  public async restoreSkippedByArchive(
    commitmentId: string,
    archivedAt: string,
    fromMonth: string,
    audit: AuditStamp,
  ): Promise<void> {
    const { error } = await this.database.client
      .from('commitment_occurrences')
      .update({ status: 'expected', ...this.updated(audit) })
      .eq('commitment_id', commitmentId)
      .eq('status', 'skipped')
      .is('transaction_id', null)
      .eq('updated_at', archivedAt)
      .gte('reference_month', fromMonth);
    if (error) throw toDomainException(error, OCCURRENCES);
  }

  public async ensureOccurrences(
    fromMonth: string,
    toMonth: string,
    stamp: GenerationStamp,
  ): Promise<number> {
    const { data, error } = await this.database.client.rpc('ensure_commitment_occurrences', {
      p_from_month: fromMonth,
      p_to_month: toMonth,
      p_audit: { at: stamp.at, by: stamp.by },
    });
    if (error) throw toDomainException(error, OCCURRENCES);
    return data;
  }

  public async listOccurrences(referenceMonth: string): Promise<StoredOccurrence[]> {
    const { data, error } = await this.database.client
      .from('commitment_occurrences')
      .select(OCCURRENCE_COLUMNS)
      .eq('reference_month', referenceMonth)
      .order('due_date');
    if (error) throw toDomainException(error, OCCURRENCES);
    return (data as OccurrenceRow[]).map((row) => this.toOccurrence(row));
  }

  public async findOccurrence(id: string): Promise<StoredOccurrence | null> {
    const { data, error } = await this.database.client
      .from('commitment_occurrences')
      .select(OCCURRENCE_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, OCCURRENCES);
    return data ? this.toOccurrence(data as OccurrenceRow) : null;
  }

  public async updateOccurrence(
    id: string,
    patch: OccurrencePatch,
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean> {
    const { data, error } = await this.database.client
      .from('commitment_occurrences')
      .update({
        ...(patch.status !== undefined && { status: patch.status }),
        ...(patch.transactionId !== undefined && { transaction_id: patch.transactionId }),
        ...(patch.expectedAmountCents !== undefined && {
          expected_amount_cents: patch.expectedAmountCents,
        }),
        ...(patch.isAmountManual !== undefined && { is_amount_manual: patch.isAmountManual }),
        ...(patch.notes !== undefined && { notes: patch.notes }),
        ...this.updated(audit),
      })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('id')
      .maybeSingle();
    if (error) throw this.occurrenceError(error);
    return data !== null;
  }

  public async suggestions(
    viewerId: string,
  ): Promise<{ readonly occurrenceId: string; readonly transactionId: string }[]> {
    const { data, error } = await this.database.client.rpc('find_occurrence_suggestions', {
      p_viewer_id: viewerId,
    });
    if (error) throw toDomainException(error, OCCURRENCES);
    return data.map((row) => ({
      occurrenceId: row.occurrence_id,
      transactionId: row.transaction_id,
    }));
  }

  public async dismissSuggestion(
    id: string,
    occurrenceId: string,
    transactionId: string,
    audit: AuditStamp,
  ): Promise<void> {
    const { error } = await this.database.client.from('occurrence_dismissals').upsert(
      {
        id,
        user_id: audit.by,
        occurrence_id: occurrenceId,
        transaction_id: transactionId,
        dismissed_at: audit.at,
        ...this.created(audit),
      },
      { onConflict: 'user_id,occurrence_id,transaction_id', ignoreDuplicates: true },
    );
    if (error) throw toDomainException(error, OCCURRENCES);
  }

  public async candidateTransactionIds(
    direction: 'in' | 'out',
    fromDate: string,
    toDate: string,
    referenceMonth: string,
  ): Promise<string[]> {
    const base = () => {
      const query = this.database.client
        .from('transactions')
        .select('id, transaction_date, accounts!inner(type), commitment_occurrences(id)')
        .is('archived_at', null)
        .eq('type', direction === 'out' ? 'expense' : 'income')
        .order('transaction_date')
        .limit(100);
      return direction === 'out' ? query.lt('amount_cents', 0) : query.gt('amount_cents', 0);
    };
    // Cartão: a compra paga a conta do mês da fatura (competência), não importa a data.
    const [byDate, byCard] = await Promise.all([
      base()
        .neq('accounts.type', AccountType.CREDIT_CARD)
        .gte('transaction_date', fromDate)
        .lte('transaction_date', toDate),
      base().eq('accounts.type', AccountType.CREDIT_CARD).eq('reference_month', referenceMonth),
    ]);
    if (byDate.error) throw toDomainException(byDate.error, TRANSACTIONS);
    if (byCard.error) throw toDomainException(byCard.error, TRANSACTIONS);
    // Uma transação paga no máximo uma ocorrência: a relação vem como objeto ou null.
    return [...byDate.data, ...byCard.data]
      .filter((row) => row.commitment_occurrences === null)
      .map((row) => row.id);
  }

  /** A mesma transação já paga outra ocorrência: é o mesmo erro de vínculo inválido. */
  private occurrenceError(error: PostgrestError) {
    if (error.code === PostgresErrorCode.UNIQUE_VIOLATION) {
      return new OccurrenceTransactionInvalidException();
    }
    return toDomainException(error, OCCURRENCES, FUNCTION_ERRORS);
  }

  private toColumns(data: CommitmentData) {
    return {
      name: data.name,
      subcategory_id: data.subcategoryId,
      due_day: data.dueDay,
      amount_type: data.amountType,
      payer_id: data.payerId,
      default_account_id: data.defaultAccountId,
      payment_method: data.paymentMethod,
      is_essential: data.isEssential,
      reminder_days_before: data.reminderDaysBefore,
    };
  }

  private created(audit: AuditStamp) {
    return { created_at: audit.at, created_by: audit.by, ...this.updated(audit) };
  }

  private updated(audit: AuditStamp) {
    return { updated_at: audit.at, updated_by: audit.by };
  }

  private toCommitment(row: CommitmentRow): Commitment {
    return {
      id: row.id,
      name: row.name,
      kind: row.kind as CategoryKind,
      subcategoryId: row.subcategory_id,
      dueDay: row.due_day,
      amountType: row.amount_type as CommitmentAmountType,
      payerId: row.payer_id,
      defaultAccountId: row.default_account_id,
      paymentMethod: row.payment_method as PaymentMethod | null,
      isEssential: row.is_essential,
      reminderDaysBefore: row.reminder_days_before,
      startMonth: row.start_month,
      amounts: [...row.commitment_amounts]
        .sort((a, b) => a.valid_from.localeCompare(b.valid_from))
        .map((amount) => ({ validFrom: amount.valid_from, amountCents: amount.amount_cents })),
      archived: row.archived_at !== null,
      updatedAt: row.updated_at,
    };
  }

  private toOccurrence(row: OccurrenceRow): StoredOccurrence {
    return {
      id: row.id,
      commitmentId: row.commitment_id,
      referenceMonth: row.reference_month,
      dueDate: row.due_date,
      expectedAmountCents: row.expected_amount_cents,
      isAmountManual: row.is_amount_manual,
      status: row.status as OccurrenceStatus,
      transactionId: row.transaction_id,
      notes: row.notes,
      updatedAt: row.updated_at,
      commitment: {
        name: row.commitments.name,
        kind: row.commitments.kind as CategoryKind,
        subcategoryId: row.commitments.subcategory_id,
        amountType: row.commitments.amount_type as CommitmentAmountType,
        payerId: row.commitments.payer_id,
        isEssential: row.commitments.is_essential,
      },
    };
  }
}
