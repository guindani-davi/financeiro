import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ReferenceMonth } from '@financeiro/shared';
import { IDashboardApi } from '../data/i.dashboard.api';

/** Painel do mês escolhido (padrão: o mês atual, em São Paulo). */
@Injectable()
export class DashboardStore {
  private readonly api = inject(IDashboardApi);
  private readonly selectedMonth = signal(ReferenceMonth.fromInstant(new Date()));

  private readonly resource = rxResource({
    params: () => ({ month: this.selectedMonth().toIsoDate() }),
    stream: ({ params }) => this.api.getMonth(params.month),
  });

  public readonly month = this.selectedMonth.asReadonly();
  public readonly dashboard = computed(() => this.resource.value() ?? null);
  public readonly isLoading = this.resource.isLoading;
  public readonly error = this.resource.error;

  /** Para as barras: a maior categoria de despesa vale 100%. */
  public readonly largestExpense = computed(() =>
    Math.max(1, ...(this.dashboard()?.expenseCategories.map((item) => item.totalCents) ?? [])),
  );

  public readonly hasMovement = computed(() => {
    const data = this.dashboard();
    return data !== null && (data.incomeCents > 0 || data.expenseCents > 0);
  });

  public changeMonth(delta: number): void {
    this.selectedMonth.update((month) => month.plusMonths(delta));
  }

  /** Busca de novo tudo o que o store mostra (ao entrar na tela; veja `refreshOnEnter`). */
  public refresh(): void {
    this.resource.reload();
  }
}
