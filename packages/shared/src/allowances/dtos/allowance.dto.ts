import type { AllowanceKind } from '../models/allowance.model.js';

/** Nova versão do valor (ou substitui a do mesmo mês). Os dois alteram os valores de qualquer um. */
export interface SaveAllowanceBody {
  userId: string;
  kind: AllowanceKind;
  /** `AAAA-MM-01`. */
  validFrom: string;
  amountCents: number;
}
