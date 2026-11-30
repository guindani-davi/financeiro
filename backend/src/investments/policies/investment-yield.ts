import type { InvestmentMonth } from '@financeiro/shared';

export type InvestmentMonthRow = Omit<InvestmentMonth, 'yieldCents'>;

/**
 * Rendimento do mês (G29) = saldo final − saldo inicial − aportes + resgates brutos. Ajustes são
 * correções, não rendimento. Sem retrato no mês, o saldo final é só a conta dos movimentos:
 * "sem dados" (o rendimento acumulado aparece no próximo mês com retrato).
 */
export function withYield(row: InvestmentMonthRow): InvestmentMonth {
  return {
    ...row,
    yieldCents:
      row.endSnapshotDate === null
        ? null
        : row.endCents -
          row.startCents -
          row.depositsCents +
          row.withdrawalsCents -
          row.adjustmentsCents,
  };
}
