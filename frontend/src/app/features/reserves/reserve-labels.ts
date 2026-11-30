import {
  Money,
  RESERVE_PERCENT_SCALE,
  type ReserveLink,
  ReserveShareKind,
} from '@financeiro/shared';

/** "integral", "R$ 200,00" ou "60%". */
export function shareLabel(link: Pick<ReserveLink, 'shareKind' | 'shareValue'>): string {
  switch (link.shareKind) {
    case ReserveShareKind.FULL:
      return 'integral';
    case ReserveShareKind.AMOUNT:
      return Money.fromCents(link.shareValue ?? 0).format();
    default:
      return `${formatPercent(link.shareValue ?? 0)}%`;
  }
}

/** Centésimos de ponto percentual → "12,5". */
export function formatPercent(hundredths: number): string {
  return (hundredths / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

/** "12,5" → 1250; fora de 0,01–100 ou inválido, `null`. */
export function parsePercent(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  const hundredths = Math.round(value * 100);
  return hundredths >= 1 && hundredths <= RESERVE_PERCENT_SCALE ? hundredths : null;
}

/** "no ritmo dos últimos 6 meses, o alvo chega em N meses". */
export function projectionLabel(monthsToTarget: number | null, hasTarget: boolean): string {
  if (!hasTarget) return 'Sem alvo definido.';
  if (monthsToTarget === null) return 'Sem projeção: alvo atingido ou saldo sem crescer.';
  return monthsToTarget === 1
    ? 'No ritmo dos últimos 6 meses, o alvo chega em 1 mês.'
    : `No ritmo dos últimos 6 meses, o alvo chega em ${monthsToTarget} meses.`;
}
