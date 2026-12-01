import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ReserveSummary } from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { LucidePlus } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { WealthNav } from '../../../../layout/wealth-nav/wealth-nav';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { ReservesApi } from '../../data/reserves.api';
import { projectionLabel } from '../../reserve-labels';

/** Patrimônio › Reservas (UC-53): saldo, % do alvo e projeção de cada reserva. */
@Component({
  selector: 'app-reserve-list',
  imports: [LucidePlus, RouterLink, MoneyPipe, MoneyInput, WealthNav],
  templateUrl: './reserve-list.html',
})
export class ReserveListPage implements OnInit {
  private readonly api = inject(ReservesApi);
  protected readonly reserves = signal<ReserveSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly creating = signal(false);
  protected readonly projectionLabel = projectionLabel;

  protected readonly name = signal('');
  protected readonly targetCents = signal<number | null>(null);
  protected readonly priority = signal(0);

  protected readonly active = computed(() =>
    (this.reserves() ?? []).filter((item) => !item.reserve.archived),
  );
  protected readonly archived = computed(() =>
    (this.reserves() ?? []).filter((item) => item.reserve.archived),
  );
  protected readonly totalCents = computed(() =>
    this.active().reduce((sum, item) => sum + item.balanceCents, 0),
  );

  public async ngOnInit(): Promise<void> {
    await this.reload();
  }

  protected async create(): Promise<void> {
    if (!this.name().trim()) {
      this.error.set('Dê um nome à reserva.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(
        this.api.create({
          name: this.name().trim(),
          description: null,
          targetCents: this.targetCents(),
          targetDate: null,
          priority: this.priority(),
        }),
      );
      this.name.set('');
      this.targetCents.set(null);
      this.creating.set(false);
      await this.reload();
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }

  private async reload(): Promise<void> {
    try {
      this.reserves.set(await firstValueFrom(this.api.list()));
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }
}
