import { Component, computed, inject } from '@angular/core';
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
