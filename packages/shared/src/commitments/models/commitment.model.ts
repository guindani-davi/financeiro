import type { CategoryKind } from '../../categories/enums/category-kind.enum.js';
import type { Transaction } from '../../transactions/models/transaction.model.js';

export const COMMITMENT_NAME_MAX_LENGTH = 80;
export const OCCURRENCE_NOTES_MAX_LENGTH = 500;
export const COMMITMENT_MAX_REMINDER_DAYS = 30;

/** Como o previsto de cada mês é calculado (UC-30). */
export enum CommitmentAmountType {
  /** O valor da versão vigente. */
  FIXED = 'fixed',
  /** Média das últimas contas pagas; sem histórico, o valor da versão vigente. */
  ESTIMATED = 'estimated',
  /** Sem valor até alguém informar no mês. */
  MONTHLY_INPUT = 'monthly_input',
}

export enum PaymentMethod {
  BOLETO = 'boleto',
  PIX = 'pix',
  CARD = 'card',
  AUTO_DEBIT = 'auto_debit',
  OTHER = 'other',
}

/** Status gravado da ocorrência. */
export enum OccurrenceStatus {
  EXPECTED = 'expected',
  SETTLED = 'settled',
  SKIPPED = 'skipped',
}

/** Status mostrado: o gravado, com "atrasada" calculada (G19). */
export enum OccurrenceDisplayStatus {
  EXPECTED = 'expected',
  OVERDUE = 'overdue',
  SETTLED = 'settled',
  SKIPPED = 'skipped',
}

/** Versão do valor, a partir de um mês (G16). */
export interface CommitmentAmount {
  /** `AAAA-MM-01`. */
  validFrom: string;
  amountCents: number;
}

/** Compromisso recorrente: conta da casa ou entrada prevista (UC-30). Do casal (G15). */
export interface Commitment {
  id: string;
  name: string;
  kind: CategoryKind;
  subcategoryId: string;
  /** 1–31; num mês mais curto, vale o último dia. */
  dueDay: number;
  amountType: CommitmentAmountType;
  /** Responsável habitual; `null` = o casal. */
  payerId: string | null;
  defaultAccountId: string | null;
  paymentMethod: PaymentMethod | null;
  isEssential: boolean;
  reminderDaysBefore: number;
  /** `AAAA-MM-01`. */
  startMonth: string;
  /** Da mais antiga para a mais nova. */
  amounts: CommitmentAmount[];
  archived: boolean;
  updatedAt: string;
}

/** Ocorrência de um compromisso num mês (UC-31). */
export interface CommitmentOccurrence {
  id: string;
  commitmentId: string;
  name: string;
  kind: CategoryKind;
  subcategoryId: string;
  amountType: CommitmentAmountType;
  payerId: string | null;
  isEssential: boolean;
  /** `AAAA-MM-01`. */
  referenceMonth: string;
  dueDate: string;
  /** `null` = a informar. */
  expectedAmountCents: number | null;
  /** O previsto foi digitado nesta ocorrência. */
  isAmountManual: boolean;
  status: OccurrenceStatus;
  displayStatus: OccurrenceDisplayStatus;
  notes: string | null;
  /** A transação ligada (paga), já com a privacidade aplicada. */
  transaction: Transaction | null;
  updatedAt: string;
}

/** Transação que pode ser o pagamento de uma ocorrência prevista (UC-32). Aceitar = ligar. */
export interface OccurrenceSuggestion {
  occurrence: CommitmentOccurrence;
  transaction: Transaction;
}
