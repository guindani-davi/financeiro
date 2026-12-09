import { Component, computed, input, output, signal } from '@angular/core';
import { MoneyPipe } from '../../core/formatting/money.pipe';
import {
  type ChartItem,
  chartItemLabel,
  type ChartSort,
  percentOf,
  sortItems,
} from '../charts/chart-item';

/** Quantas categorias ganham fatia própria; o resto vira "Outras". */
export const PIE_TOP = 5;
/** Tons da cor principal das fatias próprias, da maior para a menor. */
const SHADES = [1, 0.8, 0.62, 0.46, 0.32];
/** Cinza da mesada do outro e de "Outras". */
const MUTED_SHADE = 0.4;
const OTHERS_SHADE = 0.18;
/** Respiro entre as fatias, em % da volta. */
const GAP = 0.5;
export const OTHERS_KEY = '__others__';

/** Uma fatia da rosca (comprimentos em % da volta). */
export interface PieSlice {
  readonly key: string;
  readonly label: string;
  readonly totalCents: number;
  /** Cor: a principal (`primary`) ou cinza (`neutral`), com a opacidade. */
  readonly tone: 'primary' | 'neutral';
  readonly shade: number;
  readonly length: number;
  readonly offset: number;
  /** O item da fatia (nula em "Outras"). */
  readonly item: ChartItem | null;
}

/** As 5 maiores com fatia própria (tons da principal) e o resto em "Outras". */
export function pieSlices(items: readonly ChartItem[]): PieSlice[] {
  const positive = sortItems(
    items.filter((item) => item.totalCents > 0),
    'total',
  );
  const total = positive.reduce((sum, item) => sum + item.totalCents, 0);
  if (total === 0) return [];
  const own = positive.slice(0, PIE_TOP);
  const rest = positive.slice(PIE_TOP);
  const parts: Omit<PieSlice, 'length' | 'offset'>[] = own.map((item, index) => ({
    key: item.key,
    label: item.label,
    totalCents: item.totalCents,
    tone: item.muted ? 'neutral' : 'primary',
    shade: item.muted ? MUTED_SHADE : (SHADES[index] ?? OTHERS_SHADE),
    item,
  }));
  if (rest.length > 0) {
    parts.push({
      key: OTHERS_KEY,
      label: 'Outras',
      totalCents: rest.reduce((sum, item) => sum + item.totalCents, 0),
      tone: 'neutral',
      shade: OTHERS_SHADE,
      item: null,
    });
  }
  const gap = parts.length > 1 ? GAP : 0;
  let start = 0;
  return parts.map((part) => {
    const share = (part.totalCents / total) * 100;
    const slice = { ...part, length: Math.max(share - gap, 0), offset: start };
    start += share;
    return slice;
  });
}

/**
 * Rosca por categoria (Início e, depois, Relatórios), com a mesma entrada das barras. As 5
 * maiores têm fatia própria e o resto vira "Outras"; a legenda lista todas. Passar o mouse,
 * focar ou tocar mostra o valor e o % no centro; os itens `selectable` avisam a tela pelo
 * `select`. Ordenar muda só a legenda: as fatias ficam do maior para o menor.
 */
@Component({
  selector: 'app-pie-chart',
  imports: [MoneyPipe],
  templateUrl: './pie-chart.html',
})
export class PieChart {
  public readonly items = input.required<readonly ChartItem[]>();
  /** Nome do gráfico para leitores de tela. */
  public readonly label = input.required<string>();
  public readonly select = output<string>();

  protected readonly sort = signal<ChartSort>('total');
  protected readonly active = signal<string | null>(null);

  protected readonly slices = computed(() => pieSlices(this.items()));
  protected readonly totalCents = computed(() =>
    this.items().reduce((sum, item) => sum + item.totalCents, 0),
  );
  protected readonly legend = computed(() => sortItems(this.items(), this.sort()));

  /** Fatia de cada item: a própria ou "Outras". */
  private readonly sliceOf = computed(() => {
    const map = new Map<string, PieSlice>();
    const others = this.slices().find((slice) => slice.key === OTHERS_KEY);
    for (const item of this.items()) {
      const own = this.slices().find((slice) => slice.key === item.key);
      const slice = own ?? others;
      if (slice) map.set(item.key, slice);
    }
    return map;
  });

  /** O que o centro mostra: o item ou a fatia ativa, ou o total. */
  protected readonly center = computed(() => {
    const key = this.active();
    const item = this.items().find((candidate) => candidate.key === key);
    const slice = this.slices().find((candidate) => candidate.key === key);
    const target = item ?? slice;
    if (!target) return { label: 'Total', totalCents: this.totalCents(), percent: null };
    return {
      label: target.label,
      totalCents: target.totalCents,
      percent: percentOf(target.totalCents, this.totalCents()),
    };
  });

  /** Fatia em destaque (a do item ativo na legenda, ou a fatia ativa). */
  protected readonly activeSlice = computed(() => {
    const key = this.active();
    if (key === null) return null;
    return this.sliceOf().get(key)?.key ?? key;
  });

  protected slice(item: ChartItem): PieSlice | null {
    return this.sliceOf().get(item.key) ?? null;
  }

  protected percent(cents: number): number {
    return percentOf(cents, this.totalCents());
  }

  protected ariaLabel(item: ChartItem): string {
    return chartItemLabel(item, this.totalCents());
  }

  /** Da volta (0 a 100, a partir do topo) para o `stroke-dashoffset` do círculo. */
  protected dashOffset(slice: PieSlice): number {
    return 25 - slice.offset;
  }

  protected choose(item: ChartItem | null, key: string): void {
    this.active.set(key);
    if (item?.selectable) this.select.emit(item.key);
  }
}
