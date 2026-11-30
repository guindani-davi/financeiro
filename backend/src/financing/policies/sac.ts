import {
  addMonthsToDate,
  type FinancingContract,
  type FinancingInstallment,
  FinancingPrepaymentMode,
  type ProjectedInstallment,
} from '@financeiro/shared';

/** Prepayment como gravado (sem o saldo calculado). */
export interface PrepaymentRow {
  readonly prepaidOn: string;
  readonly amountCents: number;
  readonly mode: FinancingPrepaymentMode;
}

/** Parcelas projetadas mostradas. */
export const PROJECTION_ROWS = 12;

/** Taxa mensal equivalente à anual (juros compostos): (1 + a)^(1/12) − 1. */
export function monthlyRate(annualRateBp: number): number {
  return Math.pow(1 + annualRateBp / 10_000, 1 / 12) - 1;
}

/**
 * Saldo devedor no fim do dia (G33): o inicial − as amortizações das parcelas pagas até a data −
 * as amortizações extras até a data. Nunca negativo. Igual a `financing_balance_at`.
 */
export function balanceAt(
  contract: Pick<FinancingContract, 'initialBalanceCents'>,
  installments: readonly FinancingInstallment[],
  prepayments: readonly PrepaymentRow[],
  date: string,
): number {
  const paid = installments
    .filter((installment) => installment.paidOn !== null && installment.paidOn <= date)
    .reduce((sum, installment) => sum + installment.amortizationCents, 0);
  const extra = prepayments
    .filter((prepayment) => prepayment.prepaidOn <= date)
    .reduce((sum, prepayment) => sum + prepayment.amountCents, 0);
  return Math.max(0, contract.initialBalanceCents - paid - extra);
}

export interface Projection {
  /** Todas as parcelas que faltam depois das lançadas. */
  rows: ProjectedInstallment[];
  remainingInstallments: number;
  interestCents: number;
  endDate: string | null;
}

/**
 * Projeção SAC das parcelas depois das lançadas (UC-55), calculada a cada leitura:
 * - parte do saldo devedor depois de todas as parcelas lançadas (pagas ou não) e das extras;
 * - amortização constante: a maior entre a da última parcela lançada e saldo ÷ parcelas restantes
 *   pelo prazo (o prazo encurta com a extra que reduz o prazo); se a amortização extra mais
 *   recente, depois da última parcela, reduz a parcela, ou se não há parcela lançada, saldo ÷
 *   parcelas restantes;
 * - juros sobre o saldo, pela taxa mensal equivalente; seguros e taxas repetem a última parcela.
 */
export function sacProjection(
  contract: FinancingContract,
  installments: readonly FinancingInstallment[],
  prepayments: readonly PrepaymentRow[],
): Projection {
  const ordered = [...installments].sort((a, b) => a.number - b.number);
  const last = ordered.at(-1) ?? null;
  const lastNumber = last?.number ?? contract.firstInstallmentNumber - 1;
  const byTerm = contract.termMonths - lastNumber;
  let balance = Math.max(
    0,
    contract.initialBalanceCents -
      ordered.reduce((sum, installment) => sum + installment.amortizationCents, 0) -
      prepayments.reduce((sum, prepayment) => sum + prepayment.amountCents, 0),
  );
  if (byTerm <= 0 || balance === 0) {
    return { rows: [], remainingInstallments: 0, interestCents: 0, endDate: null };
  }

  const latestExtra = [...prepayments]
    .filter((prepayment) => last === null || prepayment.prepaidOn > last.dueDate)
    .sort((a, b) => a.prepaidOn.localeCompare(b.prepaidOn))
    .at(-1);
  const reduceInstallment =
    last === null || latestExtra?.mode === FinancingPrepaymentMode.REDUCE_INSTALLMENT;
  // No SAC a amortização nunca fica abaixo de saldo ÷ parcelas restantes; sem a extra que reduz a
  // parcela, mantém a da última (o prazo encurta quando a extra baixa o saldo).
  const byBalance = Math.ceil(balance / byTerm);
  const amortization = reduceInstallment ? byBalance : Math.max(byBalance, last.amortizationCents);
  const count = Math.min(byTerm, Math.ceil(balance / amortization));

  const rate = monthlyRate(contract.annualRateBp);
  const insurance = last?.insuranceCents ?? 0;
  const fees = last?.feesCents ?? 0;
  const firstDue = last ? addMonthsToDate(last.dueDate, 1) : contract.firstDueDate;
  const rows: ProjectedInstallment[] = [];
  for (let index = 0; index < count; index++) {
    const interest = Math.round(balance * rate);
    const amortized = index === count - 1 ? balance : Math.min(amortization, balance);
    balance -= amortized;
    rows.push({
      number: lastNumber + 1 + index,
      dueDate: addMonthsToDate(firstDue, index),
      amortizationCents: amortized,
      interestCents: interest,
      insuranceCents: insurance,
      feesCents: fees,
      totalCents: amortized + interest + insurance + fees,
      balanceAfterCents: balance,
    });
  }
  return {
    rows,
    remainingInstallments: rows.length,
    interestCents: rows.reduce((sum, row) => sum + row.interestCents, 0),
    endDate: rows.at(-1)?.dueDate ?? null,
  };
}
