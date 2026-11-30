import type { TransactionItemData } from '../mappers/transaction.mapper.js';

/**
 * Valor de cada parcela (UC-18): partes iguais em centavos; o que sobra da divisão vai para a
 * primeira (R$ 100,00 em 3 = 33,34 + 33,33 + 33,33).
 */
export function splitInstallments(totalCents: number, count: number): number[] {
  const base = Math.floor(totalCents / count);
  return Array.from({ length: count }, (_, index) =>
    index === 0 ? totalCents - base * (count - 1) : base,
  );
}

/** Parte proporcional de `value` (arredonda para baixo). */
function share(value: number, part: number, whole: number): number {
  return whole === 0 ? 0 : Math.floor((value * part) / whole);
}

/**
 * Itens (e partes de pessoas) na mesma proporção, para um valor `targetCents`. O que sobra do
 * arredondamento vai para o primeiro item; as partes nunca passam do item.
 */
export function scaleItems(
  items: readonly TransactionItemData[],
  targetCents: number,
): TransactionItemData[] {
  const total = items.reduce((sum, item) => sum + item.amountCents, 0);
  if (total === targetCents) return items.map((item) => ({ ...item }));
  const amounts = items.map((item) => share(item.amountCents, targetCents, total));
  const rest = targetCents - amounts.reduce((sum, amount) => sum + amount, 0);
  if (amounts.length > 0) amounts[0] = amounts[0]! + rest;
  return items.map((item, index) => {
    const amountCents = amounts[index]!;
    let available = amountCents;
    const shares = item.shares.map((part) => {
      const expected = Math.min(
        available,
        share(part.expectedAmountCents, amountCents, item.amountCents),
      );
      available -= expected;
      return { ...part, expectedAmountCents: expected };
    });
    return { ...item, amountCents, shares: shares.filter((part) => part.expectedAmountCents > 0) };
  });
}
