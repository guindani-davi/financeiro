import { DatePipe } from '@angular/common';
import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type Account,
  AccountType,
  type InvestmentsOverview,
  ReferenceMonth,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { WealthNav } from '../../../../layout/wealth-nav/wealth-nav';
import { errorMessageOf } from '../../../../core/http/api-error';
import { InvestmentsApi } from '../../data/investments.api';
import { monthTotals } from '../../investment-labels';

/**
 * Patrimônio › Investimentos (UC-52): o saldo de cada caixinha (o último retrato, G28) e, somando
 * todas, aportes, resgates, IR/IOF e o rendimento de cada mês (G29).
 */
@Component({
  selector: 'app-investments-overview',
  imports: [WealthNav, RouterLink, MoneyPipe, DatePipe],
  templateUrl: './investments-overview.html',
})
export class InvestmentsOverviewPage implements OnInit {
  private readonly api = inject(InvestmentsApi);
  protected readonly data = signal<InvestmentsOverview | null>(null);
  protected readonly accounts = signal<Account[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly showArchived = signal(false);

  /** Arquivadas não entram no total, mas abrem para excluir aportes e retratos. */
  protected readonly archivedBoxes = computed(() =>
    this.accounts().filter((account) => account.archivedAt !== null),
  );

  protected readonly boxes = computed(() => {
    const data = this.data();
    if (!data) return [];
    return data.balances.map((balance) => ({
      ...balance,
      nickname:
        this.accounts().find((account) => account.id === balance.accountId)?.nickname ?? 'Conta',
    }));
  });
  protected readonly totalCents = computed(() =>
    this.boxes().reduce((sum, box) => sum + box.balanceCents, 0),
  );
  protected readonly months = computed(() => monthTotals(this.data()?.months ?? []));

  public async ngOnInit(): Promise<void> {
    try {
      const [data, accounts] = await Promise.all([
        firstValueFrom(this.api.overview()),
        firstValueFrom(this.api.listAccounts()),
      ]);
      this.accounts.set(accounts.filter((account) => account.type === AccountType.INVESTMENT));
      this.data.set(data);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }

  protected toggleArchived(event: Event): void {
    this.showArchived.set((event.target as HTMLInputElement).checked);
  }

  protected monthLabel(isoDate: string): string {
    return ReferenceMonth.fromIsoDate(isoDate).format();
  }
}
