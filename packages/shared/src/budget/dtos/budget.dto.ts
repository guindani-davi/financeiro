import type { BudgetMode } from '../models/budget.model.js';

/** Nova versão da linha (ou substitui a do mesmo mês). Valores `null` encerram a linha. */
export interface SaveBudgetLineBody {
  categoryId: string;
  /** `AAAA-MM-01`. */
  validFrom: string;
  amountCents: number | null;
  emergencyAmountCents: number | null;
}

/** Ajuste só de um mês. */
export interface SaveBudgetOverrideBody {
  amountCents: number;
  emergencyAmountCents: number;
}

export interface SetBudgetModeBody {
  mode: BudgetMode;
}
