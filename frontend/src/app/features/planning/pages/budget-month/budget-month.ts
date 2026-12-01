import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type BudgetCategoryMonth,
  BudgetMode,
  BudgetScope,
  BudgetSource,
} from '@financeiro/shared';
import { MoneyValue } from '../../../../ui/money/money';
import { MonthSwitcher } from '../../../../ui/month-switcher/month-switcher';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { PlanningNav } from '../../../../layout/planning-nav/planning-nav';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { BudgetStore } from '../../state/budget.store';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';

/** Edição aberta de uma categoria. */
interface Editing {
  readonly categoryId: string;
  readonly amountCents: number | null;
  readonly emergencyAmountCents: number | null;
  /** `month` = só neste mês; `from` = a partir deste mês (nova versão). */
  readonly scope: 'from' | 'month';
}

/** Planejamento › Orçamento: previsto × realizado do mês (UC-33 a UC-35). */
@Component({
  selector: 'app-budget-month',
  imports: [MonthSwitcher, MoneyValue, PlanningNav, RouterLink, MoneyPipe, MoneyInput],
  templateUrl: './budget-month.html',
})
export class BudgetMonthPage {
  private readonly confirm = inject(ConfirmService);
  protected readonly store = inject(BudgetStore);
  protected readonly Mode = BudgetMode;
  protected readonly Scope = BudgetScope;
  protected readonly Source = BudgetSource;
  protected readonly errorMessageOf = errorMessageOf;

  protected readonly editing = signal<Editing | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Barra: realizado (cheio) e a pagar (claro) sobre o orçado. */
  protected bar(category: BudgetCategoryMonth): { spent: string; pending: string } {
    const base = Math.max(
      category.budgetedCents ?? 0,
      category.realizedCents + category.pendingCents,
      1,
    );
    const percent = (cents: number) => `${Math.min(100, Math.round((cents / base) * 100))}%`;
    return { spent: percent(category.realizedCents), pending: percent(category.pendingCents) };
  }

  protected edit(category: BudgetCategoryMonth): void {
    this.error.set(null);
    this.editing.set({
      categoryId: category.categoryId,
      amountCents: category.amountCents,
      emergencyAmountCents: category.emergencyAmountCents ?? category.amountCents,
      scope: 'from',
    });
  }

  protected isEditing(category: BudgetCategoryMonth): Editing | null {
    const current = this.editing();
    return current?.categoryId === category.categoryId ? current : null;
  }

  protected update(changes: Partial<Editing>): void {
    const current = this.editing();
    if (!current) return;
    const next = { ...current, ...changes };
    // O valor em emergência acompanha o valor enquanto não foi mexido.
    if (changes.amountCents !== undefined && current.emergencyAmountCents === current.amountCents) {
      next.emergencyAmountCents = changes.amountCents;
    }
    this.editing.set(next);
  }

  protected save(): Promise<void> {
    const current = this.editing();
    if (!current) return Promise.resolve();
    if (current.amountCents === null || current.emergencyAmountCents === null) {
      this.error.set(
        'Informe o valor e o valor em emergência (0 tira a categoria no modo Emergência).',
      );
      return Promise.resolve();
    }
    const { amountCents, emergencyAmountCents } = current;
    return this.run(() =>
      current.scope === 'month'
        ? this.store.saveOverride(current.categoryId, amountCents, emergencyAmountCents)
        : this.store.saveLine(
            current.categoryId,
            this.store.month().toIsoDate(),
            amountCents,
            emergencyAmountCents,
          ),
    );
  }

  /** Sem orçamento a partir deste mês (versão nula). */
  protected async end(category: BudgetCategoryMonth): Promise<void> {
    if (
      !(await this.confirm.ask(
        `Tirar o orçamento de "${category.name}" a partir deste mês?`,
        'Tirar orçamento',
      ))
    ) {
      return Promise.resolve();
    }
    return this.run(() =>
      this.store.saveLine(category.categoryId, this.store.month().toIsoDate(), null, null),
    );
  }

  protected undoOverride(category: BudgetCategoryMonth): Promise<void> {
    return this.run(() => this.store.deleteOverride(category.categoryId));
  }

  protected setMode(mode: BudgetMode): Promise<void> {
    return this.run(() => this.store.setMode(mode));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      this.editing.set(null);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}
