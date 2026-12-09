import { Component, computed, input, output, signal } from '@angular/core';
import { MoneyPipe } from '../../core/formatting/money.pipe';
import {
  type ChartItem,
  chartItemLabel,
  type ChartSort,
  compactMoney,
  percentOf,
  sortItems,
} from '../charts/chart-item';

/** Uma barra do gráfico: o mesmo item da pizza. */
export type BarChartBar = ChartItem;
export type BarChartSort = ChartSort;

/** Topo do eixo num valor redondo (1, 2, 2,5 ou 5 × 10ⁿ por linha) e as linhas da grade. */
export function chartAxis(maxCents: number, lines = 4): { maxCents: number; ticks: number[] } {
  if (maxCents <= 0) return { maxCents: 100, ticks: [0, 100] };
  const raw = maxCents / lines;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((factor) => raw <= factor * magnitude) ?? 10) * magnitude;
  const top = Math.ceil(maxCents / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= top + step / 2; value += step) ticks.push(Math.round(value));
  return { maxCents: top, ticks };
}

/**
 * Barras verticais por categoria (Início e, depois, Relatórios). A altura é proporcional ao topo
 * do eixo. Passar o mouse, focar ou tocar mostra o valor e o % do total; as barras `selectable`
 * avisam a tela pelo `select`. Ordenar e "Bolso x benefício" ficam no próprio gráfico.
 */
@Component({
  selector: 'app-bar-chart',
  imports: [MoneyPipe],
  templateUrl: './bar-chart.html',
})
export class BarChart {
  public readonly bars = input.required<readonly BarChartBar[]>();
  /** Nome do gráfico para leitores de tela. */
  public readonly label = input.required<string>();
  public readonly select = output<string>();

  protected readonly sort = signal<BarChartSort>('total');
  protected readonly stacked = signal(false);
  protected readonly active = signal<string | null>(null);

  protected readonly sorted = computed(() => sortItems(this.bars(), this.sort()));
  protected readonly totalCents = computed(() =>
    this.bars().reduce((sum, bar) => sum + bar.totalCents, 0),
  );
  protected readonly hasBenefit = computed(() => this.bars().some((bar) => bar.benefitCents > 0));
  protected readonly axis = computed(() =>
    chartAxis(Math.max(0, ...this.bars().map((bar) => bar.totalCents))),
  );
  protected readonly showStacked = computed(() => this.stacked() && this.hasBenefit());
  protected readonly activeBar = computed(
    () => this.bars().find((bar) => bar.key === this.active()) ?? null,
  );

  protected height(cents: number): string {
    return `${(cents / this.axis().maxCents) * 100}%`;
  }

  protected percent(cents: number): number {
    return percentOf(cents, this.totalCents());
  }

  protected compact(cents: number): string {
    return compactMoney(cents);
  }

  protected ariaLabel(bar: BarChartBar): string {
    return chartItemLabel(bar, this.totalCents());
  }

  protected toggleStacked(event: Event): void {
    this.stacked.set((event.target as HTMLInputElement).checked);
  }

  protected choose(bar: BarChartBar): void {
    this.active.set(bar.key);
    if (bar.selectable) this.select.emit(bar.key);
  }
}
