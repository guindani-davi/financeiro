import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CategoryTotal } from '@financeiro/shared';
import {
  LucideChartColumn,
  LucideChartPie,
  LucideChevronLeft,
  LucideChevronRight,
  LucidePlus,
} from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { BarChart, type BarChartBar } from '../../../../ui/bar-chart/bar-chart';
import { MoneyValue } from '../../../../ui/money/money';
import { PieChart } from '../../../../ui/pie-chart/pie-chart';
import { DashboardStore } from '../../state/dashboard.store';

/** Início: painel do mês por competência (UC-60, versão simples). */
@Component({
  selector: 'app-month-dashboard',
  imports: [
    BarChart,
    PieChart,
    LucideChartColumn,
    LucideChartPie,
    LucideChevronLeft,
    LucideChevronRight,
    LucidePlus,
    RouterLink,
    MoneyPipe,
    MoneyValue,
  ],
  templateUrl: './month-dashboard.html',
})
export class MonthDashboardPage {
  protected readonly store = inject(DashboardStore);
  protected readonly errorMessageOf = errorMessageOf;

  /** Saldo do mês: real (padrão) ou contando que as pessoas paguem o que devem do mês. */
  protected readonly countMonthReceivables = signal(false);
  /** Patrimônio: hoje (padrão) ou contando que as pessoas paguem tudo o que devem. */
  protected readonly countAllReceivables = signal(false);

  /**
   * Despesas e saldo do mês. A API já tira as partes das pessoas da despesa (como se pagassem);
   * o real devolve a parte delas que ainda está em aberto.
   */
  protected readonly month = computed(() => {
    const data = this.store.dashboard();
    if (!data) return { expenseCents: 0, balanceCents: 0 };
    const open = this.countMonthReceivables() ? 0 : data.receivables.monthOpenCents;
    return { expenseCents: data.expenseCents + open, balanceCents: data.balanceCents - open };
  });

  protected readonly netWorthCents = computed(() => {
    const data = this.store.dashboard();
    if (!data) return 0;
    return data.netWorthCents + (this.countAllReceivables() ? data.receivables.totalOpenCents : 0);
  });

  /** Barras ou pizza nos dois gráficos; a escolha fica no navegador. */
  protected readonly chartView = signal<ChartView>(readChartView());

  protected setChartView(view: ChartView): void {
    this.chartView.set(view);
    try {
      localStorage.setItem(CHART_VIEW_KEY, view);
    } catch {
      // Sem armazenamento (aba privada): vale só nesta visita.
    }
  }

  /** Categoria aberta em cada gráfico (as barras viram as subcategorias dela). */
  private readonly opened = signal<Record<ChartKind, string | null>>({
    expense: null,
    income: null,
  });

  /** Despesas e, abaixo, receitas por categoria (ou pelas subcategorias da aberta). */
  protected readonly charts = computed(() => {
    const data = this.store.dashboard();
    if (!data) return [];
    const chart = (
      kind: ChartKind,
      title: string,
      empty: string,
      totalCents: number,
      categories: readonly CategoryTotal[],
    ) => {
      const open = categories.find((category) => keyOf(category) === this.opened()[kind]) ?? null;
      const bars: BarChartBar[] = open
        ? open.subcategories.map((subcategory) => ({
            key: subcategory.subcategoryId,
            label: subcategory.name,
            totalCents: subcategory.totalCents,
            benefitCents: subcategory.benefitCents,
            order: subcategory.order,
          }))
        : categories.map((category) => ({
            key: keyOf(category),
            label: category.name,
            totalCents: category.totalCents,
            benefitCents: category.benefitCents,
            order: category.order,
            muted: category.isPrivateSummary,
            selectable: category.subcategories.length > 0,
          }));
      return { kind, title, empty, open, bars, totalCents: open?.totalCents ?? totalCents };
    };
    return [
      chart(
        'expense',
        'Despesas por categoria',
        'Nenhuma despesa',
        data.expenseCents,
        data.expenseCategories,
      ),
      chart(
        'income',
        'Receitas por categoria',
        'Nenhuma receita',
        data.incomeCents,
        data.incomeCategories,
      ),
    ];
  });

  public constructor() {
    // Outro mês: os gráficos voltam para as categorias.
    effect(() => {
      this.store.month();
      untracked(() => this.opened.set({ expense: null, income: null }));
    });
  }

  protected openCategory(kind: ChartKind, key: string | null): void {
    this.opened.update((opened) => ({ ...opened, [kind]: key }));
  }
}

type ChartKind = 'expense' | 'income';
type ChartView = 'bars' | 'pie';

const CHART_VIEW_KEY = 'financeiro.dashboard-chart';

function readChartView(): ChartView {
  try {
    return localStorage.getItem(CHART_VIEW_KEY) === 'pie' ? 'pie' : 'bars';
  } catch {
    return 'bars';
  }
}

/** A linha privada não tem categoria: o nome a identifica. */
function keyOf(category: CategoryTotal): string {
  return category.categoryId ?? category.name;
}
