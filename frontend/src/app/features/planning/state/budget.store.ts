import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { BudgetMode, BudgetScope, ReferenceMonth } from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { IPlanningApi } from '../data/i.planning.api';

const SCOPE_KEY = 'financeiro.budget-scope';

function readScope(): BudgetScope {
  try {
    return localStorage.getItem(SCOPE_KEY) === BudgetScope.POCKET
      ? BudgetScope.POCKET
      : BudgetScope.TOTAL;
  } catch {
    return BudgetScope.TOTAL;
  }
}

/** Planejamento › Orçamento (UC-33 a UC-35): o mês escolhido e as gravações. */
@Injectable()
export class BudgetStore {
  private readonly api = inject(IPlanningApi);
  private readonly selectedMonth = signal(ReferenceMonth.fromInstant(new Date()));

  /** Total ou só o bolso (UC-45); lembrado neste aparelho. */
  private readonly selectedScope = signal(readScope());

  private readonly resource = rxResource({
    params: () => ({ month: this.selectedMonth().toIsoDate(), scope: this.selectedScope() }),
    stream: ({ params }) => this.api.getBudget(params.month, params.scope),
  });

  public readonly month = this.selectedMonth.asReadonly();
  public readonly scope = this.selectedScope.asReadonly();

  public setScope(scope: BudgetScope): void {
    this.selectedScope.set(scope);
    try {
      localStorage.setItem(SCOPE_KEY, scope);
    } catch {
      // Sem armazenamento (aba privada): vale só nesta visita.
    }
  }
  public readonly budget = computed(() => this.resource.value() ?? null);
  public readonly isLoading = this.resource.isLoading;
  public readonly error = this.resource.error;
  public readonly isEmergency = computed(() => this.budget()?.mode === BudgetMode.EMERGENCY);

  public changeMonth(delta: number): void {
    this.selectedMonth.update((month) => month.plusMonths(delta));
  }

  public async setMode(mode: BudgetMode): Promise<void> {
    await firstValueFrom(this.api.setBudgetMode(this.monthIso(), { mode }));
    this.resource.reload();
  }

  /** Nova versão a partir de um mês (G16); `null` nos dois encerra a linha. */
  public async saveLine(
    categoryId: string,
    validFrom: string,
    amountCents: number | null,
    emergencyAmountCents: number | null,
  ): Promise<void> {
    await firstValueFrom(
      this.api.saveBudgetLine({ categoryId, validFrom, amountCents, emergencyAmountCents }),
    );
    this.resource.reload();
  }

  /** Ajuste só do mês mostrado. */
  public async saveOverride(
    categoryId: string,
    amountCents: number,
    emergencyAmountCents: number,
  ): Promise<void> {
    await firstValueFrom(
      this.api.saveBudgetOverride(this.monthIso(), categoryId, {
        amountCents,
        emergencyAmountCents,
      }),
    );
    this.resource.reload();
  }

  public async deleteOverride(categoryId: string): Promise<void> {
    await firstValueFrom(this.api.deleteBudgetOverride(this.monthIso(), categoryId));
    this.resource.reload();
  }

  /** Busca de novo tudo o que o store mostra (ao entrar na tela; veja `refreshOnEnter`). */
  public refresh(): void {
    this.resource.reload();
  }

  private monthIso(): string {
    return this.selectedMonth().toIsoDate();
  }
}
