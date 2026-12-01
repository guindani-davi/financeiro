import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { type AllowanceKind, ReferenceMonth } from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { IPlanningApi } from '../data/i.planning.api';

/** Planejamento › Mesada (UC-36): o mês escolhido e os valores. */
@Injectable()
export class AllowanceStore {
  private readonly api = inject(IPlanningApi);
  private readonly selectedMonth = signal(ReferenceMonth.fromInstant(new Date()));

  private readonly resource = rxResource({
    params: () => ({ month: this.selectedMonth().toIsoDate() }),
    stream: ({ params }) => this.api.getAllowanceSummary(params.month),
  });

  public readonly month = this.selectedMonth.asReadonly();
  public readonly summary = computed(() => this.resource.value() ?? null);
  public readonly isLoading = this.resource.isLoading;
  public readonly error = this.resource.error;

  public changeMonth(delta: number): void {
    this.selectedMonth.update((month) => month.plusMonths(delta));
  }

  /** Nova versão do valor a partir de um mês (G16). */
  public async save(
    userId: string,
    kind: AllowanceKind,
    validFrom: string,
    amountCents: number,
  ): Promise<void> {
    await firstValueFrom(this.api.saveAllowance({ userId, kind, validFrom, amountCents }));
  }

  /** Busca de novo tudo o que o store mostra (ao entrar na tela; veja `refreshOnEnter`). */
  public refresh(): void {
    this.resource.reload();
  }
}
