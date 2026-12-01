import { Component, computed, input, output } from '@angular/core';
import type { Person, SplitShare } from '@financeiro/shared';
import { LucideX } from '@lucide/angular';
import { MoneyPipe } from '../../core/formatting/money.pipe';
import { MoneyInput } from '../money-input/money-input';

/** Divisão igual entre o casal e N pessoas; o centavo que sobra fica com o casal (G24). */
export function equalShares(totalCents: number, personIds: readonly string[]): SplitShare[] {
  const each = Math.floor(totalCents / (personIds.length + 1));
  return personIds.map((personId) => ({ personId, expectedAmountCents: each }));
}

/** O que há de errado no rateio de um item, ou `null`. */
export function sharesProblem(
  amountCents: number | null,
  shares: readonly SplitShare[],
): string | null {
  if (shares.length === 0) return null;
  if (shares.some((share) => !share.personId)) return 'Escolha a pessoa de cada parte.';
  if (new Set(shares.map((share) => share.personId)).size !== shares.length) {
    return 'Cada pessoa aparece uma vez só no rateio.';
  }
  if (shares.some((share) => !(share.expectedAmountCents > 0))) {
    return 'Cada parte precisa de um valor maior que zero.';
  }
  const total = shares.reduce((sum, share) => sum + share.expectedAmountCents, 0);
  if (amountCents !== null && total > amountCents) return 'As partes passam do valor do item.';
  return null;
}

/**
 * Rateio de um item de despesa com pessoas (UC-41): parte de cada pessoa e o que fica com o
 * casal. Atalhos: tudo para uma pessoa e dividir igualmente.
 */
@Component({
  selector: 'app-split-editor',
  imports: [LucideX, MoneyInput, MoneyPipe],
  template: `
    @if (shares().length === 0) {
      <button
        class="link link-hover link-primary text-sm"
        type="button"
        [disabled]="people().length === 0"
        (click)="start()"
      >
        Dividir com pessoas
      </button>
      @if (people().length === 0) {
        <span class="ml-2 text-xs text-muted">Cadastre pessoas em Configurações › Pessoas.</span>
      }
    } @else {
      <div class="grid gap-2 rounded-lg bg-base-200 p-2">
        @for (share of shares(); track $index; let index = $index) {
          <div class="grid grid-cols-[1fr_9rem_auto] items-center gap-2">
            <select
              class="select w-full"
              [attr.aria-label]="'Pessoa da parte ' + (index + 1)"
              [value]="share.personId"
              (change)="update(index, { personId: $any($event.target).value })"
            >
              <option value="" disabled [selected]="!share.personId">Pessoa…</option>
              @for (person of people(); track person.id) {
                <option [value]="person.id" [selected]="person.id === share.personId">
                  {{ person.name }}
                </option>
              }
            </select>
            <app-money-input
              [ariaLabel]="'Valor da parte ' + (index + 1)"
              [value]="share.expectedAmountCents"
              (valueChange)="update(index, { expectedAmountCents: $event ?? 0 })"
            />
            <button
              class="btn btn-ghost btn-sm"
              type="button"
              [attr.aria-label]="'Remover parte ' + (index + 1)"
              (click)="remove(index)"
            >
              <svg lucideX></svg>
            </button>
          </div>
        }
        <div class="flex flex-wrap items-center gap-3 text-sm">
          <button class="link link-hover link-primary" type="button" (click)="add()">
            + pessoa
          </button>
          <button class="link link-hover link-primary" type="button" (click)="splitEqually()">
            Dividir igualmente
          </button>
          <button
            class="link link-hover link-primary"
            type="button"
            [disabled]="shares().length !== 1"
            (click)="allToOne()"
          >
            Tudo para a pessoa
          </button>
          <span class="ml-auto text-secondary-ink">
            Casal: <span class="tabular-nums">{{ coupleCents() | money }}</span>
          </span>
        </div>
        @if (problem(); as message) {
          <p class="text-sm text-error" role="alert">{{ message }}</p>
        }
      </div>
    }
  `,
})
export class SplitEditor {
  /** Valor do item, em centavos. */
  public readonly amountCents = input<number | null>(null);
  public readonly shares = input<readonly SplitShare[]>([]);
  public readonly people = input<readonly Person[]>([]);
  public readonly sharesChange = output<SplitShare[]>();

  protected readonly coupleCents = computed(
    () =>
      (this.amountCents() ?? 0) -
      this.shares().reduce((sum, share) => sum + (share.expectedAmountCents || 0), 0),
  );
  protected readonly problem = computed(() => sharesProblem(this.amountCents(), this.shares()));

  protected start(): void {
    this.sharesChange.emit(equalShares(this.amountCents() ?? 0, ['']));
  }

  protected add(): void {
    this.sharesChange.emit([...this.shares(), { personId: '', expectedAmountCents: 0 }]);
  }

  protected remove(index: number): void {
    this.sharesChange.emit(this.shares().filter((_, position) => position !== index));
  }

  protected update(index: number, changes: Partial<SplitShare>): void {
    this.sharesChange.emit(
      this.shares().map((share, position) =>
        position === index ? { ...share, ...changes } : share,
      ),
    );
  }

  protected splitEqually(): void {
    const ids = this.shares().map((share) => share.personId);
    this.sharesChange.emit(equalShares(this.amountCents() ?? 0, ids));
  }

  /** 100% para uma pessoa (o casal fica com zero). */
  protected allToOne(): void {
    const [only] = this.shares();
    if (only) this.sharesChange.emit([{ ...only, expectedAmountCents: this.amountCents() ?? 0 }]);
  }
}
