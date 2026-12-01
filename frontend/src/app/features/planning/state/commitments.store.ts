import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  CategoryKind,
  type Commitment,
  type CommitmentOccurrence,
  type OccurrenceSuggestion,
  type CreateCommitmentBody,
  OccurrenceStatus,
  ReferenceMonth,
  type Subcategory,
  type Transaction,
  type UpdateCommitmentBody,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { IPlanningApi } from '../data/i.planning.api';

export interface CommitmentSubcategoryChoice {
  readonly subcategory: Subcategory;
  readonly categoryName: string;
  readonly kind: CategoryKind;
}

export interface MonthTotals {
  readonly expectedCents: number;
  readonly paidCents: number;
  /** Previstas ainda abertas (as "a informar" não somam). */
  readonly openCents: number;
}

/** Planejamento › Contas da casa (UC-30 a UC-32): o mês, os compromissos e os dados de apoio. */
@Injectable()
export class CommitmentsStore {
  private readonly api = inject(IPlanningApi);
  private readonly selectedMonth = signal(ReferenceMonth.fromInstant(new Date()));

  private readonly occurrencesResource = rxResource({
    params: () => ({ month: this.selectedMonth().toIsoDate() }),
    stream: ({ params }) => this.api.listOccurrences(params.month),
  });
  private readonly commitmentsResource = rxResource({ stream: () => this.api.listCommitments() });
  /** Depois das ocorrências do mês: abrir o mês gera as que faltam, e elas entram nas sugestões. */
  private readonly suggestionsResource = rxResource({
    params: () => this.occurrencesResource.value(),
    stream: () => this.api.listSuggestions(),
  });
  private readonly accountsResource = rxResource({ stream: () => this.api.listAccounts() });
  private readonly categoriesResource = rxResource({ stream: () => this.api.listCategories() });
  private readonly usersResource = rxResource({ stream: () => this.api.listUsers() });

  public readonly month = this.selectedMonth.asReadonly();
  public readonly occurrences = computed(() => this.occurrencesResource.value() ?? []);
  public readonly isLoading = this.occurrencesResource.isLoading;
  public readonly loadError = this.occurrencesResource.error;
  public readonly commitments = computed(() => this.commitmentsResource.value() ?? []);
  public readonly users = computed(() => this.usersResource.value() ?? []);
  public readonly accounts = computed(() =>
    (this.accountsResource.value() ?? []).filter((account) => account.isActive()),
  );

  /** Subcategorias ativas e não privadas (compromisso é do casal, G15). */
  public readonly subcategories = computed<CommitmentSubcategoryChoice[]>(() =>
    (this.categoriesResource.value() ?? [])
      .filter((category) => category.isActive())
      .flatMap((category) =>
        category.subcategories
          .filter((subcategory) => subcategory.archivedAt === null && !subcategory.isPrivate)
          .map((subcategory) => ({
            subcategory,
            categoryName: category.name,
            kind: category.kind,
          })),
      ),
  );

  public readonly expenses = computed(() => this.byKind(CategoryKind.EXPENSE));
  public readonly incomes = computed(() => this.byKind(CategoryKind.INCOME));

  /** Sugestões de vínculo de uma ocorrência (UC-32). */
  public suggestionsFor(occurrenceId: string): OccurrenceSuggestion[] {
    return (this.suggestionsResource.value() ?? []).filter(
      (item) => item.occurrence.id === occurrenceId,
    );
  }

  public async dismissSuggestion(suggestion: OccurrenceSuggestion): Promise<void> {
    await firstValueFrom(
      this.api.dismissSuggestion({
        occurrenceId: suggestion.occurrence.id,
        transactionId: suggestion.transaction.id,
      }),
    );
    this.suggestionsResource.reload();
  }

  public changeMonth(delta: number): void {
    this.selectedMonth.update((month) => month.plusMonths(delta));
  }

  public totals(kind: CategoryKind): MonthTotals {
    let expectedCents = 0;
    let paidCents = 0;
    let openCents = 0;
    for (const item of this.byKind(kind)) {
      if (item.status === OccurrenceStatus.SKIPPED) continue;
      const expected = item.expectedAmountCents ?? 0;
      expectedCents += expected;
      if (item.status === OccurrenceStatus.SETTLED) {
        paidCents += Math.abs(item.transaction?.amountCents ?? expected);
      } else {
        openCents += expected;
      }
    }
    return { expectedCents, paidCents, openCents };
  }

  public commitment(id: string): Commitment | undefined {
    return this.commitments().find((item) => item.id === id);
  }

  public subcategoryName(id: string): string {
    const choice = this.subcategories().find((item) => item.subcategory.id === id);
    return choice ? `${choice.categoryName} › ${choice.subcategory.name}` : 'Subcategoria';
  }

  public userName(id: string | null): string {
    if (id === null) return 'Casal';
    return this.users().find((user) => user.id === id)?.name ?? 'Usuário';
  }

  public accountName(id: string): string {
    return this.accounts().find((account) => account.id === id)?.nickname ?? 'Conta';
  }

  /** Quem pagou = dono da conta da transação (ou o casal). */
  public paidBy(transaction: Transaction): string {
    const account = this.accounts().find((item) => item.id === transaction.accountId);
    return account ? this.userName(account.ownerId) : 'Conta';
  }

  public async createCommitment(body: CreateCommitmentBody): Promise<Commitment> {
    const created = await firstValueFrom(this.api.createCommitment(body));
    this.refresh();
    return created;
  }

  public async updateCommitment(id: string, body: UpdateCommitmentBody): Promise<Commitment> {
    const updated = await firstValueFrom(this.api.updateCommitment(id, body));
    this.refresh();
    return updated;
  }

  public async settle(occurrence: CommitmentOccurrence, transactionId: string): Promise<void> {
    await firstValueFrom(
      this.api.settle(occurrence.id, { transactionId, updatedAt: occurrence.updatedAt }),
    );
    this.occurrencesResource.reload();
    this.suggestionsResource.reload();
  }

  public async skip(occurrence: CommitmentOccurrence, notes: string | null): Promise<void> {
    await firstValueFrom(this.api.skip(occurrence.id, { notes, updatedAt: occurrence.updatedAt }));
    this.occurrencesResource.reload();
  }

  public async reopen(occurrence: CommitmentOccurrence): Promise<void> {
    await firstValueFrom(this.api.reopen(occurrence.id, { updatedAt: occurrence.updatedAt }));
    this.occurrencesResource.reload();
  }

  public async setExpected(
    occurrence: CommitmentOccurrence,
    expectedAmountCents: number | null,
  ): Promise<void> {
    await firstValueFrom(
      this.api.updateOccurrence(occurrence.id, {
        expectedAmountCents,
        notes: occurrence.notes,
        updatedAt: occurrence.updatedAt,
      }),
    );
    this.occurrencesResource.reload();
  }

  public candidates(occurrence: CommitmentOccurrence): Promise<Transaction[]> {
    return firstValueFrom(this.api.candidates(occurrence.id));
  }

  /** Busca de novo tudo o que o store mostra (ao entrar na tela; veja `refreshOnEnter`). */
  public refresh(): void {
    this.occurrencesResource.reload();
    this.commitmentsResource.reload();
    this.suggestionsResource.reload();
    this.accountsResource.reload();
    this.categoriesResource.reload();
    this.usersResource.reload();
  }

  private byKind(kind: CategoryKind): CommitmentOccurrence[] {
    return this.occurrences().filter((item) => item.kind === kind);
  }
}
