import { monthsToTarget, percentOfTarget } from './reserve-progress.js';

const months = (...balances: number[]) =>
  balances.map((balanceCents, index) => ({
    referenceMonth: `2026-${String(index + 1).padStart(2, '0')}-01`,
    balanceCents,
  }));

describe('percentOfTarget', () => {
  it('em % inteiro, para baixo; sem alvo, nulo', () => {
    expect(percentOfTarget(2_999, 10_000)).toBe(29);
    expect(percentOfTarget(12_000, 10_000)).toBe(120);
    expect(percentOfTarget(5_000, null)).toBeNull();
  });
});

describe('monthsToTarget', () => {
  it('no ritmo dos últimos 6 meses', () => {
    // De 0 a 60.000 em 6 meses: 10.000 por mês; faltam 40.000 → 4 meses.
    const history = months(50_000, 0, 10_000, 20_000, 30_000, 40_000, 50_000, 60_000);
    expect(monthsToTarget(history, 60_000, 100_000)).toBe(4);
  });

  it('com menos de 6 meses, usa o mais antigo que houver', () => {
    expect(monthsToTarget(months(0, 30_000), 30_000, 100_000)).toBe(3);
  });

  it('sem alvo, alvo atingido, um mês só ou sem crescimento: nulo', () => {
    expect(monthsToTarget(months(0, 10_000), 10_000, null)).toBeNull();
    expect(monthsToTarget(months(0, 10_000), 10_000, 10_000)).toBeNull();
    expect(monthsToTarget(months(10_000), 10_000, 50_000)).toBeNull();
    expect(monthsToTarget(months(20_000, 10_000), 10_000, 50_000)).toBeNull();
  });
});
