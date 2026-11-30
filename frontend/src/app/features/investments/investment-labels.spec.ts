import type { InvestmentMonth } from '@financeiro/shared';
import { monthTotals } from './investment-labels';

const month = (accountId: string, yieldCents: number | null): InvestmentMonth => ({
  accountId,
  referenceMonth: '2026-11-01',
  startCents: 0,
  endCents: 10_000,
  depositsCents: 1_000,
  withdrawalsCents: 500,
  adjustmentsCents: 0,
  incomeTaxCents: 30,
  iofCents: 5,
  endSnapshotDate: yieldCents === null ? null : '2026-11-30',
  yieldCents,
});

describe('monthTotals', () => {
  it('soma as caixinhas; o rendimento só das que têm retrato no mês', () => {
    expect(monthTotals([month('a', 120), month('b', null)])).toEqual([
      {
        referenceMonth: '2026-11-01',
        endCents: 20_000,
        depositsCents: 2_000,
        withdrawalsCents: 1_000,
        taxesCents: 70,
        yieldCents: 120,
      },
    ]);
  });

  it('nenhuma com retrato: sem dados', () => {
    expect(monthTotals([month('a', null)])[0]!.yieldCents).toBeNull();
  });
});
