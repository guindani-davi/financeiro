import type {
  CategoryKind,
  Commitment,
  CommitmentAmount,
  CommitmentAmountType,
  OccurrenceStatus,
  PaymentMethod,
} from '@financeiro/shared';
import type { AuditStamp } from '../../common/models/audit-stamp.js';

/** Campos que a edição pode mudar. */
export interface CommitmentData {
  readonly name: string;
  readonly subcategoryId: string;
  readonly dueDay: number;
  readonly amountType: CommitmentAmountType;
  readonly payerId: string | null;
  readonly defaultAccountId: string | null;
  readonly paymentMethod: PaymentMethod | null;
  readonly isEssential: boolean;
  readonly reminderDaysBefore: number;
}

export interface NewCommitmentData extends CommitmentData {
  readonly kind: CategoryKind;
  readonly startMonth: string;
}

/** Ocorrência com o que a tela precisa do compromisso. */
export interface StoredOccurrence {
  readonly id: string;
  readonly commitmentId: string;
  readonly referenceMonth: string;
  readonly dueDate: string;
  readonly expectedAmountCents: number | null;
  readonly isAmountManual: boolean;
  readonly status: OccurrenceStatus;
  readonly transactionId: string | null;
  readonly notes: string | null;
  readonly updatedAt: string;
  readonly commitment: {
    readonly name: string;
    readonly kind: CategoryKind;
    readonly subcategoryId: string;
    readonly amountType: CommitmentAmountType;
    readonly payerId: string | null;
    readonly isEssential: boolean;
  };
}

export interface OccurrencePatch {
  readonly status?: OccurrenceStatus;
  readonly transactionId?: string | null;
  readonly expectedAmountCents?: number | null;
  readonly isAmountManual?: boolean;
  readonly notes?: string | null;
}

/** Quem gera as ocorrências; `by` null = o job diário (fica em nome de quem alterou o compromisso). */
export interface GenerationStamp {
  readonly at: string;
  readonly by: string | null;
}

export abstract class ICommitmentsRepository {
  /** Todos, inclusive os arquivados, com as versões do valor. */
  public abstract list(): Promise<Commitment[]>;

  public abstract findById(id: string): Promise<Commitment | null>;

  public abstract create(
    id: string,
    data: NewCommitmentData,
    firstAmount: { readonly id: string; readonly amountCents: number } | null,
    audit: AuditStamp,
  ): Promise<void>;

  /** `false` = alguém alterou desde `expectedUpdatedAt`. */
  public abstract update(
    id: string,
    data: CommitmentData & { readonly archived: boolean },
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean>;

  /** Versão nova; no mesmo mês de uma existente, substitui o valor. */
  public abstract upsertAmount(
    id: string,
    commitmentId: string,
    amount: CommitmentAmount,
    audit: AuditStamp,
  ): Promise<void>;

  /** Ocorrências ainda previstas a partir do mês viram puladas (ao arquivar). */
  public abstract skipExpectedFrom(
    commitmentId: string,
    fromMonth: string,
    audit: AuditStamp,
  ): Promise<void>;

  /** Quando o compromisso foi arquivado (`null` se não está arquivado ou não existe). */
  public abstract findArchivedAt(commitmentId: string): Promise<string | null>;

  /**
   * Desfaz o arquivamento nas ocorrências: as que ele pulou (sem pagamento e sem alteração
   * depois, isto é, com `updated_at` igual a `archivedAt`) voltam a previstas, a partir do mês.
   */
  public abstract restoreSkippedByArchive(
    commitmentId: string,
    archivedAt: string,
    fromMonth: string,
    audit: AuditStamp,
  ): Promise<void>;

  /** `ensure_commitment_occurrences`: devolve quantas criou. */
  public abstract ensureOccurrences(
    fromMonth: string,
    toMonth: string,
    stamp: GenerationStamp,
  ): Promise<number>;

  public abstract listOccurrences(referenceMonth: string): Promise<StoredOccurrence[]>;

  public abstract findOccurrence(id: string): Promise<StoredOccurrence | null>;

  /** `false` = mudou desde a leitura. */
  public abstract updateOccurrence(
    id: string,
    patch: OccurrencePatch,
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean>;

  /** find_occurrence_suggestions: pares que quem vê pode ver, menos os que ignorou. */
  public abstract suggestions(
    viewerId: string,
  ): Promise<{ readonly occurrenceId: string; readonly transactionId: string }[]>;

  public abstract dismissSuggestion(
    id: string,
    occurrenceId: string,
    transactionId: string,
    audit: AuditStamp,
  ): Promise<void>;

  /**
   * Transações ativas na direção certa e ainda sem ocorrência que podem pagar a ocorrência do
   * `referenceMonth`: em cartão de crédito, as da mesma competência (o mês da fatura); nas demais
   * contas, as com data entre `fromDate` e `toDate` (a visibilidade fica no serviço).
   */
  public abstract candidateTransactionIds(
    direction: 'in' | 'out',
    fromDate: string,
    toDate: string,
    referenceMonth: string,
  ): Promise<string[]>;
}
