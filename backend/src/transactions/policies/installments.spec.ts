import type { TransactionItemData } from '../mappers/transaction.mapper.js';
import { scaleItems, splitInstallments } from './installments.js';

const item = (
  id: string,
  amountCents: number,
  shares: [string, number][] = [],
): TransactionItemData => ({
  id,
  subcategoryId: `sub-${id}`,
  amountCents,
  notes: null,
  shares: shares.map(([personId, expected]) => ({
    id: `${id}-${personId}`,
    personId,
    expectedAmountCents: expected,
  })),
});

describe('installments', () => {
  it('divide em partes iguais; o resto fica na primeira', () => {
    expect(splitInstallments(10_000, 3)).toEqual([3_334, 3_333, 3_333]);
    expect(splitInstallments(30_000, 3)).toEqual([10_000, 10_000, 10_000]);
  });

  it('itens e partes na mesma proporção da parcela', () => {
    const scaled = scaleItems([item('a', 60_000, [['pai', 30_000]]), item('b', 30_000)], 30_001);
    expect(scaled.map((entry) => entry.amountCents)).toEqual([20_001, 10_000]);
    expect(scaled[0]!.shares).toEqual([
      { id: 'a-pai', personId: 'pai', expectedAmountCents: 10_000 },
    ]);
    expect(scaled.reduce((sum, entry) => sum + entry.amountCents, 0)).toBe(30_001);
  });

  it('mesmo valor: devolve uma cópia igual', () => {
    const items = [item('a', 5_000, [['pai', 1_000]])];
    expect(scaleItems(items, 5_000)).toEqual(items);
  });
});
