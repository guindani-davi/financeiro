import { computed, inject, Injectable } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  CategoryKind,
  type CreateWriteOffBody,
  type PersonReceivableDetail,
  type RefundWriteOff,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { IPlanningApi } from '../data/i.planning.api';

export interface ExpenseOption {
  readonly id: string;
  readonly categoryName: string;
  readonly name: string;
}

/** Planejamento › A receber (UC-43, UC-44). */
@Injectable()
export class ReceivablesStore {
  private readonly api = inject(IPlanningApi);

  private readonly summaryResource = rxResource({ stream: () => this.api.getReceivables() });
  private readonly categoriesResource = rxResource({ stream: () => this.api.listCategories() });

  public readonly summary = computed(() => this.summaryResource.value() ?? null);
  public readonly isLoading = this.summaryResource.isLoading;
  public readonly error = this.summaryResource.error;

  /** Subcategorias de despesa ativas e fora da mesada, para a baixa (G27). */
  public readonly expenseOptions = computed<ExpenseOption[]>(() =>
    (this.categoriesResource.value() ?? [])
      .filter((category) => category.kind === CategoryKind.EXPENSE && category.isActive())
      .flatMap((category) =>
        category.subcategories
          .filter((subcategory) => subcategory.archivedAt === null && !subcategory.isPrivate)
          .map((subcategory) => ({
            id: subcategory.id,
            categoryName: category.name,
            name: subcategory.name,
          })),
      ),
  );

  /** Busca de novo tudo o que o store mostra (ao entrar na tela; veja `refreshOnEnter`). */
  public refresh(): void {
    this.summaryResource.reload();
    this.categoriesResource.reload();
  }

  public person(personId: string): Promise<PersonReceivableDetail> {
    return firstValueFrom(this.api.getPersonReceivable(personId));
  }

  public writeOff(body: CreateWriteOffBody): Promise<PersonReceivableDetail> {
    return firstValueFrom(this.api.createWriteOff(body));
  }

  public undoWriteOff(writeOff: RefundWriteOff): Promise<void> {
    return firstValueFrom(this.api.undoWriteOff(writeOff.id, writeOff.updatedAt));
  }

  public async applyCredit(personId: string): Promise<number> {
    return (await firstValueFrom(this.api.applyCredit(personId))).appliedCents;
  }
}
