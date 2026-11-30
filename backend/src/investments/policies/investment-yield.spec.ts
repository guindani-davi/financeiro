import { withYield } from './investment-yield.js';

const base = {
  accountId: 'acc',
  referenceMonth: '2026-11-01',
  startCents: 100_000,
  endCents: 152_000,
  depositsCents: 50_000,
  withdrawalsCents: 0,
  adjustmentsCents: 0,
  incomeTaxCents: 0,
  iofCents: 0,
  endSnapshotDate: '2026-11-30',
};

describe('withYield', () => {
  it('rendimento = final − inicial − aportes + resgates brutos', () => {
    expect(withYield(base).yieldCents).toBe(2_000);
    expect(
      withYield({ ...base, endCents: 72_500, depositsCents: 0, withdrawalsCents: 30_000 })
        .yieldCents,
    ).toBe(2_500);
  });

  it('ajuste não é rendimento', () => {
    expect(withYield({ ...base, endCents: 148_000, adjustmentsCents: -4_000 }).yieldCents).toBe(
      2_000,
    );
  });

  it('sem retrato no mês, sem dados', () => {
    expect(withYield({ ...base, endSnapshotDate: null }).yieldCents).toBeNull();
  });
});
