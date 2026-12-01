import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CategoryKind,
  type Commitment,
  CommitmentAmountType,
  type CommitmentOccurrence,
  DomainExceptionCode,
  OccurrenceStatus,
  type OccurrenceSuggestion,
  type Transaction,
} from '@financeiro/shared';
import { LucidePlus } from '@lucide/angular';
import { MoneyValue } from '../../../../ui/money/money';
import { MonthSwitcher } from '../../../../ui/month-switcher/month-switcher';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { PlanningNav } from '../../../../layout/planning-nav/planning-nav';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import {
  AMOUNT_TYPE_LABELS,
  dayMonth,
  OCCURRENCE_STATUS_BADGES,
  OCCURRENCE_STATUS_LABELS,
} from '../../planning-labels';
import { CommitmentsStore } from '../../state/commitments.store';

/** O que está aberto embaixo de uma ocorrência. */
type Panel =
  | { readonly kind: 'link'; readonly id: string; readonly candidates: Transaction[] | null }
  | { readonly kind: 'amount'; readonly id: string; readonly cents: number | null };

/** Planejamento › Contas da casa: o mês por vencimento (UC-30 a UC-32). */
@Component({
  selector: 'app-commitments-month',
  imports: [LucidePlus, MonthSwitcher, MoneyValue, PlanningNav, RouterLink, MoneyPipe, MoneyInput],
  templateUrl: './commitments-month.html',
})
export class CommitmentsMonth {
  protected readonly store = inject(CommitmentsStore);
  protected readonly Kind = CategoryKind;
  protected readonly Status = OccurrenceStatus;
  protected readonly statusLabels = OCCURRENCE_STATUS_LABELS;
  protected readonly statusBadges = OCCURRENCE_STATUS_BADGES;
  protected readonly amountTypeLabels = AMOUNT_TYPE_LABELS;
  protected readonly dayMonth = dayMonth;
  protected readonly errorMessageOf = errorMessageOf;

  protected readonly tab = signal<CategoryKind>(CategoryKind.EXPENSE);
  protected readonly panel = signal<Panel | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly items = computed(() =>
    this.tab() === CategoryKind.EXPENSE ? this.store.expenses() : this.store.incomes(),
  );
  protected readonly totals = computed(() => this.store.totals(this.tab()));
  protected readonly activeCommitments = computed(() =>
    this.store.commitments().filter((item) => !item.archived),
  );
  protected readonly archivedCommitments = computed(() =>
    this.store.commitments().filter((item) => item.archived),
  );

  /** Valor sem sinal: a aba já diz se é despesa ou receita. */
  protected abs(cents: number): number {
    return Math.abs(cents);
  }

  protected isOpen(occurrence: CommitmentOccurrence): boolean {
    return occurrence.status === OccurrenceStatus.EXPECTED;
  }

  /** Valor vigente no mês mostrado (G16); antes da primeira versão, a primeira. */
  protected currentAmount(commitment: Commitment): number | null {
    const month = this.store.month().toIsoDate();
    const versions = commitment.amounts;
    const vigent = versions.filter((version) => version.validFrom <= month).at(-1);
    return (vigent ?? versions[0])?.amountCents ?? null;
  }

  protected isMonthlyInput(commitment: Commitment): boolean {
    return commitment.amountType === CommitmentAmountType.MONTHLY_INPUT;
  }

  protected async openLink(occurrence: CommitmentOccurrence): Promise<void> {
    this.panel.set({ kind: 'link', id: occurrence.id, candidates: null });
    await this.run(async () => {
      const candidates = await this.store.candidates(occurrence);
      this.panel.set({ kind: 'link', id: occurrence.id, candidates });
    });
  }

  protected openAmount(occurrence: CommitmentOccurrence): void {
    this.panel.set({ kind: 'amount', id: occurrence.id, cents: occurrence.expectedAmountCents });
  }

  protected setPanelCents(cents: number | null): void {
    const current = this.panel();
    if (current?.kind === 'amount') this.panel.set({ ...current, cents });
  }

  protected linkPanel(occurrence: CommitmentOccurrence) {
    const current = this.panel();
    return current?.kind === 'link' && current.id === occurrence.id ? current : null;
  }

  protected amountPanel(occurrence: CommitmentOccurrence) {
    const current = this.panel();
    return current?.kind === 'amount' && current.id === occurrence.id ? current : null;
  }

  protected settle(occurrence: CommitmentOccurrence, transaction: Transaction): Promise<void> {
    return this.run(async () => {
      await this.store.settle(occurrence, transaction.id);
      this.panel.set(null);
    });
  }

  protected saveAmount(occurrence: CommitmentOccurrence, cents: number | null): Promise<void> {
    return this.run(async () => {
      await this.store.setExpected(occurrence, cents);
      this.panel.set(null);
    });
  }

  protected acceptSuggestion(suggestion: OccurrenceSuggestion): Promise<void> {
    return this.run(() => this.store.settle(suggestion.occurrence, suggestion.transaction.id));
  }

  protected dismissSuggestion(suggestion: OccurrenceSuggestion): Promise<void> {
    return this.run(() => this.store.dismissSuggestion(suggestion));
  }

  protected skip(occurrence: CommitmentOccurrence): Promise<void> {
    const notes = window.prompt(`Pular "${occurrence.name}" neste mês? Motivo (opcional):`, '');
    if (notes === null) return Promise.resolve();
    return this.run(() => this.store.skip(occurrence, notes.trim() || null));
  }

  protected reopen(occurrence: CommitmentOccurrence): Promise<void> {
    return this.run(() => this.store.reopen(occurrence));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        this.panel.set(null);
        this.store.refresh();
      }
    } finally {
      this.busy.set(false);
    }
  }
}
