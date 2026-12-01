import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import type { AllocationCandidate, PersonAllowance } from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { ReservesApi } from '../../../reserves/data/reserves.api';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';

/**
 * Destinar a sobra da mesada a uma reserva (UC-37): escolhe um aporte real dos últimos 60 dias
 * numa caixinha vinculada à reserva; o valor sai do acumulado (G32). Só para a própria mesada.
 */
@Component({
  selector: 'app-allowance-allocation',
  imports: [MoneyPipe, MoneyInput, DatePipe],
  template: `
    <div class="mt-3 border-t border-base-300 pt-3 text-sm">
      @if (error(); as message) {
        <p class="alert alert-error alert-soft mb-2" role="alert">{{ message }}</p>
      }
      @if (open()) {
        <form
          class="grid gap-3 sm:grid-cols-2"
          aria-label="Destinar a uma reserva"
          (submit)="$event.preventDefault(); allocate()"
        >
          @if (candidates().length === 0) {
            <p class="text-muted sm:col-span-2">
              Nenhum aporte dos últimos 60 dias numa caixinha vinculada a uma reserva. Faça o aporte
              em Patrimônio › Investimentos e volte aqui.
            </p>
          } @else {
            <label class="block sm:col-span-2">
              <span class="field-label">Aporte</span>
              <select
                id="allocation-movement"
                class="select w-full"
                (change)="pick($any($event.target).value)"
              >
                @for (candidate of candidates(); track candidate.investmentMovementId) {
                  <option
                    [value]="candidate.investmentMovementId"
                    [selected]="candidate.investmentMovementId === movementId()"
                  >
                    {{ candidate.movementDate | date: 'dd/MM' : 'UTC' }} ·
                    {{ candidate.accountName }} · {{ candidate.grossCents | money }} (resta
                    {{ candidate.availableCents | money }})
                  </option>
                }
              </select>
            </label>
            <label class="block">
              <span class="field-label">Reserva</span>
              <select
                id="allocation-reserve"
                class="select w-full"
                (change)="reserveId.set($any($event.target).value)"
              >
                @for (reserve of selected()?.reserves ?? []; track reserve.id) {
                  <option [value]="reserve.id" [selected]="reserve.id === reserveId()">
                    {{ reserve.name }}
                  </option>
                }
              </select>
            </label>
            <label class="block" for="allocation-amount">
              <span class="field-label">Valor (até {{ maxCents() | money }})</span>
              <app-money-input inputId="allocation-amount" [(value)]="amountCents" />
            </label>
            <div class="flex gap-2 sm:col-span-2">
              <button class="btn btn-primary btn-sm" type="submit" [disabled]="busy()">
                Destinar
              </button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="open.set(false)">
                Cancelar
              </button>
            </div>
          }
        </form>
      } @else if (person().accumulatedCents > 0) {
        <button class="btn btn-ghost btn-sm" type="button" (click)="start()">
          Destinar a uma reserva
        </button>
      }

      @if (person().allocations.length > 0) {
        <ul class="mt-2 grid gap-1">
          @for (allocation of person().allocations; track allocation.id) {
            <li class="flex items-center justify-between gap-2">
              <span>
                {{ allocation.allocatedOn | date: 'dd/MM/yyyy' : 'UTC' }} ·
                {{ allocation.reserveName }}
              </span>
              <span class="flex items-center gap-3">
                <span class="money">{{ allocation.amountCents | money }}</span>
                <button
                  class="link link-hover link-primary text-xs"
                  type="button"
                  [disabled]="busy()"
                  (click)="undo(allocation.id)"
                >
                  Desfazer
                </button>
              </span>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class AllowanceAllocation {
  private readonly confirm = inject(ConfirmService);
  private readonly api = inject(ReservesApi);
  public readonly person = input.required<PersonAllowance>();
  /** Avisa para recarregar a mesada (o acumulado mudou). */
  public readonly changed = output<void>();

  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly candidates = signal<AllocationCandidate[]>([]);
  protected readonly movementId = signal('');
  protected readonly reserveId = signal('');
  protected readonly amountCents = signal<number | null>(null);

  protected readonly selected = computed(() =>
    this.candidates().find((candidate) => candidate.investmentMovementId === this.movementId()),
  );
  protected readonly maxCents = computed(() =>
    Math.min(this.selected()?.availableCents ?? 0, this.person().accumulatedCents),
  );

  protected async start(): Promise<void> {
    this.error.set(null);
    try {
      const candidates = await firstValueFrom(this.api.allocationCandidates());
      this.candidates.set(candidates);
      this.pick(candidates[0]?.investmentMovementId ?? '');
      this.open.set(true);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }

  protected pick(movementId: string): void {
    this.movementId.set(movementId);
    this.reserveId.set(this.selected()?.reserves[0]?.id ?? '');
    this.amountCents.set(this.maxCents() || null);
  }

  protected async allocate(): Promise<void> {
    const amount = this.amountCents();
    if (amount === null || amount <= 0 || amount > this.maxCents()) {
      this.error.set('Informe um valor até o acumulado e o que resta do aporte.');
      return;
    }
    await this.run(async () => {
      await firstValueFrom(
        this.api.allocate({
          reserveId: this.reserveId(),
          investmentMovementId: this.movementId(),
          amountCents: amount,
        }),
      );
      this.open.set(false);
    });
  }

  protected async undo(id: string): Promise<void> {
    if (
      !(await this.confirm.ask('Desfazer a destinação? O valor volta ao acumulado.', 'Desfazer'))
    ) {
      return Promise.resolve();
    }
    return this.run(async () => {
      await firstValueFrom(this.api.undoAllocation(id));
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      this.changed.emit();
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}
