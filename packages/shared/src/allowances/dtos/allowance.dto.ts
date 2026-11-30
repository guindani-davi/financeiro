import type { AllowanceKind } from '../models/allowance.model.js';

/** Nova versão do valor (ou substitui a do mesmo mês). Os dois alteram os valores de qualquer um. */
export interface SaveAllowanceBody {
  userId: string;
  kind: AllowanceKind;
  /** `AAAA-MM-01`. */
  validFrom: string;
  amountCents: number;
}

/** Destinar parte da sobra a uma reserva por um aporte (UC-37). */
export interface CreateAllowanceAllocationBody {
  reserveId: string;
  investmentMovementId: string;
  /** Maior que zero; no máximo o acumulado e o que resta do aporte. */
  amountCents: number;
}
