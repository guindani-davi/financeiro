import { Component, inject, signal } from '@angular/core';
import { AllowanceKind, type PersonAllowance, ReferenceMonth } from '@financeiro/shared';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { PlanningNav } from '../../../../layout/planning-nav/planning-nav';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { AllowanceStore } from '../../state/allowance.store';
import { AllowanceAllocation } from './allowance-allocation';

/** Edição aberta dos valores de uma pessoa. */
interface Editing {
  readonly userId: string;
  readonly basicCents: number | null;
  readonly extraCents: number | null;
  /** `AAAA-MM-01`. */
  readonly validFrom: string;
}

/** Planejamento › Mesada (UC-36): a sua em detalhe; a do outro, só os totais (P2). */
@Component({
  selector: 'app-allowance-month',
  imports: [
    LucideChevronLeft,
    LucideChevronRight,
    PlanningNav,
    MoneyPipe,
    MoneyInput,
    AllowanceAllocation,
  ],
  templateUrl: './allowance-month.html',
})
export class AllowanceMonthPage {
  protected readonly store = inject(AllowanceStore);
  protected readonly errorMessageOf = errorMessageOf;
  protected readonly editing = signal<Editing | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected monthLabel(isoDate: string): string {
    return ReferenceMonth.fromIsoDate(isoDate).format();
  }

  protected abs(cents: number): number {
    return Math.abs(cents);
  }

  protected edit(person: PersonAllowance): void {
    this.error.set(null);
    this.editing.set({
      userId: person.userId,
      basicCents: person.basicCents,
      extraCents: person.extraCents,
      validFrom: this.store.month().toIsoDate(),
    });
  }

  protected isEditing(person: PersonAllowance): Editing | null {
    const current = this.editing();
    return current?.userId === person.userId ? current : null;
  }

  protected update(changes: Partial<Editing>): void {
    const current = this.editing();
    if (current) this.editing.set({ ...current, ...changes });
  }

  protected setValidFrom(value: string): void {
    if (value) this.update({ validFrom: `${value}-01` });
  }

  /** Grava só o que mudou, como versões a partir do mês escolhido. */
  protected async save(person: PersonAllowance): Promise<void> {
    const current = this.editing();
    if (!current) return;
    if (current.basicCents === null || current.extraCents === null) {
      this.error.set('Informe a mesada básica e a extra (pode ser zero).');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      if (current.basicCents !== person.basicCents) {
        await this.store.save(
          person.userId,
          AllowanceKind.BASIC,
          current.validFrom,
          current.basicCents,
        );
      }
      if (current.extraCents !== person.extraCents) {
        await this.store.save(
          person.userId,
          AllowanceKind.EXTRA,
          current.validFrom,
          current.extraCents,
        );
      }
      this.editing.set(null);
      this.store.reload();
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}
