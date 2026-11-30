/** Modalidade da amortização extra (UC-56). */
export enum FinancingPrepaymentMode {
  /** Mantém a parcela e encurta o prazo. */
  REDUCE_TERM = 'reduce_term',
  /** Mantém o prazo e reduz a parcela. */
  REDUCE_INSTALLMENT = 'reduce_installment',
}

/** Contrato de financiamento (UC-55), SAC. O acompanhamento pode começar no meio dele. */
export interface FinancingContract {
  id: string;
  accountId: string;
  /** Valor financiado. */
  principalCents: number;
  /** `AAAA-MM-DD`. */
  contractDate: string;
  /** Taxa anual em centésimos de ponto percentual (9,5% a.a. = 950). */
  annualRateBp: number;
  /** Prazo total, em meses. */
  termMonths: number;
  /** Saldo devedor antes da parcela `firstInstallmentNumber`. */
  initialBalanceCents: number;
  /** A primeira parcela acompanhada no app. */
  firstInstallmentNumber: number;
  /** Vencimento dela (`AAAA-MM-DD`). */
  firstDueDate: string;
  updatedAt: string;
}

/** Parcela do boleto (UC-56). A soma das partes é o total. */
export interface FinancingInstallment {
  id: string;
  number: number;
  dueDate: string;
  totalCents: number;
  amortizationCents: number;
  interestCents: number;
  insuranceCents: number;
  feesCents: number;
  /** Nula = ainda não paga. */
  paidOn: string | null;
  /** A despesa do pagamento (Moradia › Parcela do apartamento), se ligada. */
  transactionId: string | null;
}

/** Amortização extra (UC-56, G34). */
export interface FinancingPrepayment {
  id: string;
  prepaidOn: string;
  amountCents: number;
  mode: FinancingPrepaymentMode;
  /** Saldo devedor informado pela Caixa depois dela. */
  reportedBalanceCents: number | null;
  /** Saldo devedor calculado pelo app no dia (G33), para conferir com o informado. */
  computedBalanceCents: number;
  /** A conta corrente de onde saiu o dinheiro. */
  counterpartAccountId: string | null;
}

/** Uma parcela da projeção SAC (calculada, não gravada). */
export interface ProjectedInstallment {
  number: number;
  dueDate: string;
  amortizationCents: number;
  interestCents: number;
  insuranceCents: number;
  feesCents: number;
  totalCents: number;
  /** Saldo devedor depois dela. */
  balanceAfterCents: number;
}

/** Tela do financiamento (UC-55). */
export interface FinancingSummary {
  accountId: string;
  /** Nulo = conta de financiamento ainda sem contrato. */
  contract: FinancingContract | null;
  /** Saldo devedor hoje (G33): inicial − amortizações pagas − amortizações extras. */
  balanceCents: number;
  /** Amortizações das parcelas pagas + amortizações extras. */
  amortizedCents: number;
  interestPaidCents: number;
  /** Seguros e taxas das parcelas pagas. */
  insuranceAndFeesPaidCents: number;
  /** Do número mais recente ao mais antigo. */
  installments: FinancingInstallment[];
  /** Da mais recente à mais antiga. */
  prepayments: FinancingPrepayment[];
  /** Parcelas que faltam depois das lançadas (pela projeção). */
  remainingInstallments: number;
  /** As próximas 12 parcelas projetadas (a primeira preenche o próximo boleto). */
  projection: ProjectedInstallment[];
  /** Juros de todas as parcelas projetadas até o fim. */
  projectedInterestCents: number;
  /** Vencimento da última parcela projetada; nulo se nada falta. */
  projectedEndDate: string | null;
}

/** Despesa que pode ser o pagamento de uma parcela: mesmo valor, perto do vencimento. */
export interface FinancingPaymentCandidate {
  transactionId: string;
  transactionDate: string;
  amountCents: number;
  description: string;
}
