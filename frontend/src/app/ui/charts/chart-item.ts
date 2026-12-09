import { Money } from '@financeiro/shared';

/** Um item dos gráficos por categoria (barras e pizza); valores em centavos, positivos. */
export interface ChartItem {
  readonly key: string;
  readonly label: string;
  readonly totalCents: number;
  /** Parte do total que passou por benefício (Caju); nas barras, aparece empilhada. */
  readonly benefitCents: number;
  /** Ordem das Configurações, para "Ordem das categorias". */
  readonly order: number;
  /** Linha que não se abre (a mesada do outro): cor neutra. */
  readonly muted?: boolean;
  /** Tocar no item avisa a tela (`select`), por exemplo para abrir as subcategorias. */
  readonly selectable?: boolean;
}

/** "Maior valor" ou "Ordem das categorias". */
export type ChartSort = 'total' | 'order';

export function sortItems<T extends ChartItem>(items: readonly T[], sort: ChartSort): T[] {
  return [...items].sort((a, b) =>
    sort === 'total' ? b.totalCents - a.totalCents : a.order - b.order,
  );
}

/** % inteiro do total (0 quando o total é zero). */
export function percentOf(cents: number, totalCents: number): number {
  return totalCents === 0 ? 0 : Math.round((cents / totalCents) * 100);
}

const COMPACT = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** "R$ 1,5 mil", para os rótulos do eixo. */
export function compactMoney(cents: number): string {
  return COMPACT.format(cents / 100);
}

/** Rótulo para leitores de tela: "Moradia, R$ 3.370,00, 56%. Abrir subcategorias". */
export function chartItemLabel(item: ChartItem, totalCents: number): string {
  return (
    `${item.label}, ${Money.fromCents(item.totalCents).format()}, ` +
    `${percentOf(item.totalCents, totalCents)}%` +
    (item.selectable ? '. Abrir subcategorias' : '')
  );
}
