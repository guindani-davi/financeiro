import type { InvestmentMovement, InvestmentSnapshot } from '../models/investment.model.js';

/** Registrar o retrato do dia (UC-51); de novo no mesmo dia substitui. */
export interface SaveInvestmentSnapshotBody {
  snapshotDate: InvestmentSnapshot['snapshotDate'];
  /** Zero ou mais. */
  balanceCents: InvestmentSnapshot['balanceCents'];
}

/** Registrar aporte, resgate ou ajuste (UC-50). */
export interface CreateInvestmentMovementBody {
  kind: InvestmentMovement['kind'];
  movementDate: InvestmentMovement['movementDate'];
  /** Aporte e resgate: maior que zero; ajuste: com sinal, diferente de zero. */
  grossCents: InvestmentMovement['grossCents'];
  /** Só no resgate. */
  incomeTaxCents?: InvestmentMovement['incomeTaxCents'];
  /** Só no resgate. */
  iofCents?: InvestmentMovement['iofCents'];
  /** A conta corrente; obrigatória no aporte e no resgate, ausente no ajuste. */
  counterpartAccountId?: string;
  description?: string;
}
