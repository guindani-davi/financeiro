/** Tipo de movimento de uma conta de investimento (UC-50). */
export enum InvestmentMovementKind {
  /** Aporte: sai da conta corrente e entra na caixinha. */
  DEPOSIT = 'deposit',
  /** Resgate: sai o bruto da caixinha; chega o líquido na conta corrente. */
  WITHDRAWAL = 'withdrawal',
  /** Correção do saldo, sem passar pela conta corrente (com sinal). */
  ADJUSTMENT = 'adjustment',
}

/** Retrato de saldo (UC-51, G28): o que o app do banco mostra, no fim do dia. */
export interface InvestmentSnapshot {
  id: string;
  accountId: string;
  /** `AAAA-MM-DD`. */
  snapshotDate: string;
  balanceCents: number;
  updatedAt: string;
}

export interface InvestmentMovement {
  id: string;
  accountId: string;
  kind: InvestmentMovementKind;
  /** `AAAA-MM-DD`. */
  movementDate: string;
  /** Aporte e resgate: positivo; ajuste: com sinal. */
  grossCents: number;
  incomeTaxCents: number;
  iofCents: number;
  /** Bruto − IR − IOF: o que chega na conta corrente no resgate. */
  netCents: number;
  /** A conta corrente do aporte ou do resgate; nulo no ajuste. */
  counterpartAccountId: string | null;
  description: string | null;
  createdAt: string;
}

/** Um mês de uma conta de investimento (UC-52). */
export interface InvestmentMonth {
  accountId: string;
  /** `AAAA-MM-01`. */
  referenceMonth: string;
  /** Saldo no fim do mês anterior. */
  startCents: number;
  /** Saldo no fim do mês. */
  endCents: number;
  depositsCents: number;
  /** Resgates brutos. */
  withdrawalsCents: number;
  adjustmentsCents: number;
  incomeTaxCents: number;
  iofCents: number;
  /** Data do último retrato dentro do mês; nula = sem retrato no mês. */
  endSnapshotDate: string | null;
  /** Rendimento (G29); nulo quando o mês não tem retrato ("sem dados"). */
  yieldCents: number | null;
}

/** Saldo atual de uma conta de investimento (G28). */
export interface InvestmentBalance {
  accountId: string;
  /** Último retrato mais os movimentos depois dele. */
  balanceCents: number;
  /** Data do último retrato; nula = ainda sem retrato (vale o saldo inicial). */
  snapshotDate: string | null;
}

/** Tela Investimentos (UC-52): saldos e meses de todas as contas de investimento ativas. */
export interface InvestmentsOverview {
  balances: InvestmentBalance[];
  /** Do mais antigo ao mais recente, por conta. */
  months: InvestmentMonth[];
}

/** Uma conta de investimento: saldo, meses, retratos e movimentos (do mais recente ao mais antigo). */
export interface InvestmentAccountDetail {
  balance: InvestmentBalance;
  months: InvestmentMonth[];
  snapshots: InvestmentSnapshot[];
  movements: InvestmentMovement[];
}
