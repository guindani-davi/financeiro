import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChevronLeft, LucideChevronRight, LucidePlus } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { MoneyValue } from '../../../../ui/money/money';
import { DashboardStore } from '../../state/dashboard.store';

/** Início: painel do mês por competência (UC-60, versão simples). */
@Component({
  selector: 'app-month-dashboard',
  imports: [LucideChevronLeft, LucideChevronRight, LucidePlus, RouterLink, MoneyPipe, MoneyValue],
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

  /** Para as barras: a maior categoria de despesa vale 100%. */
  private readonly largestExpense = computed(() =>
    Math.max(
      1,
      ...(this.store.dashboard()?.expenseCategories.map((item) => item.totalCents) ?? []),
    ),
  );

  protected barWidth(totalCents: number): string {
    return `${Math.max(2, Math.round((totalCents / this.largestExpense()) * 100))}%`;
  }
}
