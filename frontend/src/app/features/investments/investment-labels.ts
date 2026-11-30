import { InvestmentMovementKind, type InvestmentMonth } from '@financeiro/shared';

export const MOVEMENT_KIND_LABELS: Readonly<Record<InvestmentMovementKind, string>> = {
  [InvestmentMovementKind.DEPOSIT]: 'Aporte',
  [InvestmentMovementKind.WITHDRAWAL]: 'Resgate',
  [InvestmentMovementKind.ADJUSTMENT]: 'Ajuste',
};

/** Dia de hoje em São Paulo (`AAAA-MM-DD`). */
export function todayInSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

/** Um mês somando as contas: rendimento só das que têm retrato no mês (nulo se nenhuma tem). */
export interface MonthTotal {
  referenceMonth: string;
  endCents: number;
  depositsCents: number;
  withdrawalsCents: number;
  taxesCents: number;
  yieldCents: number | null;
}

/** Soma por mês, do mais recente ao mais antigo. */
export function monthTotals(months: readonly InvestmentMonth[]): MonthTotal[] {
  const byMonth = new Map<string, MonthTotal>();
  for (const month of months) {
    const total = byMonth.get(month.referenceMonth) ?? {
      referenceMonth: month.referenceMonth,
      endCents: 0,
      depositsCents: 0,
      withdrawalsCents: 0,
      taxesCents: 0,
      yieldCents: null,
    };
    byMonth.set(month.referenceMonth, {
      ...total,
      endCents: total.endCents + month.endCents,
      depositsCents: total.depositsCents + month.depositsCents,
      withdrawalsCents: total.withdrawalsCents + month.withdrawalsCents,
      taxesCents: total.taxesCents + month.incomeTaxCents + month.iofCents,
      yieldCents:
        month.yieldCents === null ? total.yieldCents : (total.yieldCents ?? 0) + month.yieldCents,
    });
  }
  return [...byMonth.values()].sort((a, b) => b.referenceMonth.localeCompare(a.referenceMonth));
}
