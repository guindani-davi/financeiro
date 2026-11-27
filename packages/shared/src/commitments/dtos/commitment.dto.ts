import type { CategoryKind } from '../../categories/enums/category-kind.enum.js';
import type {
  CommitmentAmount,
  CommitmentAmountType,
  PaymentMethod,
} from '../models/commitment.model.js';

interface CommitmentFields {
  name: string;
  subcategoryId: string;
  dueDay: number;
  amountType: CommitmentAmountType;
  payerId: string | null;
  defaultAccountId: string | null;
  paymentMethod: PaymentMethod | null;
  isEssential: boolean;
  reminderDaysBefore: number;
}

export interface CreateCommitmentBody extends CommitmentFields {
  kind: CategoryKind;
  /** `AAAA-MM-01`. */
  startMonth: string;
  /** Obrigatório em `fixed` e `estimated` (vira a primeira versão, a partir do mês de início). */
  amountCents: number | null;
}

/** O tipo e o mês de início não mudam. */
export interface UpdateCommitmentBody extends CommitmentFields {
  /** Nova versão do valor (G16); `null` = não mexer. Mesmo mês de uma versão existente a substitui. */
  newAmount: CommitmentAmount | null;
  archived?: boolean;
  updatedAt: string;
}

/** Ligar uma transação a uma ocorrência prevista (UC-32). */
export interface SettleOccurrenceBody {
  transactionId: string;
  updatedAt: string;
}

/** Pular o mês (ex.: isenção). */
export interface SkipOccurrenceBody {
  notes: string | null;
  updatedAt: string;
}

/** Desfazer: paga ou pulada volta a prevista. */
export interface ReopenOccurrenceBody {
  updatedAt: string;
}

/** Previsto e observação de uma ocorrência. Previsto `null` = volta ao calculado. */
export interface UpdateOccurrenceBody {
  expectedAmountCents: number | null;
  notes: string | null;
  updatedAt: string;
}

/** Ignorar uma sugestão de vínculo: não volta para quem ignorou. */
export interface DismissOccurrenceSuggestionBody {
  occurrenceId: string;
  transactionId: string;
}
