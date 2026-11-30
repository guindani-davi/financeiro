import type { ReserveMonth } from '@financeiro/shared';

/** Meses usados no ritmo da projeção (UC-53). */
export const PROJECTION_WINDOW = 6;

/** Saldo ÷ alvo, em % inteiro (para baixo); sem alvo, nulo. */
export function percentOfTarget(balanceCents: number, targetCents: number | null): number | null {
  if (targetCents === null || targetCents <= 0) return null;
  return Math.floor((Math.max(balanceCents, 0) * 100) / targetCents);
}

/**
 * Meses até o alvo no ritmo dos últimos 6 meses (UC-53): crescimento médio por mês entre o saldo
 * de 6 meses atrás (ou o mais antigo que houver) e o do mês atual. Nulo sem alvo, com o alvo já
 * atingido, com menos de dois meses ou sem crescimento.
 */
export function monthsToTarget(
  months: readonly ReserveMonth[],
  balanceCents: number,
  targetCents: number | null,
): number | null {
  if (targetCents === null || balanceCents >= targetCents || months.length < 2) return null;
  const lastIndex = months.length - 1;
  const baseIndex = Math.max(0, lastIndex - PROJECTION_WINDOW);
  const span = lastIndex - baseIndex;
  const rate = (months[lastIndex]!.balanceCents - months[baseIndex]!.balanceCents) / span;
  if (rate <= 0) return null;
  return Math.ceil((targetCents - balanceCents) / rate);
}
