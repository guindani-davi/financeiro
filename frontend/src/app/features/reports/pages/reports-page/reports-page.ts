import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  type Account,
  type PeriodReport,
  REPORT_MAX_MONTHS,
  REPORT_SHARED_OWNER,
  ReferenceMonth,
  type SafeUser,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { SessionStore } from '../../../../core/session/session.store';
import { todayInSaoPaulo } from '../../../investments/investment-labels';
import { ReportsApi } from '../../data/reports.api';
import { groupAccountsByOwner } from '../../../../ui/account-groups/account-groups';

export type ReportTab = 'expenses' | 'evolution' | 'income';

/** `AAAA-MM` do input month → `AAAA-MM-01`. */
function firstOf(month: string): string {
  return `${month}-01`;
}

/** Percentual inteiro de `part` em `total` (0 se total zero). */
export function percentOf(part: number, total: number): number {
  return total > 0 ? Math.round((part * 100) / total) : 0;
}

/**
 * Relatórios (UC-61): período e filtros de pessoa e conta (G38), com três visões: despesas por
 * categoria, evolução mês a mês e receitas por fonte. A privacidade (G37) já vem do back-end.
 */
@Component({
  selector: 'app-reports-page',
  imports: [MoneyPipe],
  templateUrl: './reports-page.html',
})
export class ReportsPage {
  private readonly api = inject(ReportsApi);
  private readonly session = inject(SessionStore);
  protected readonly SHARED = REPORT_SHARED_OWNER;
  protected readonly percentOf = percentOf;

  private readonly current = ReferenceMonth.fromIsoDate(todayInSaoPaulo());
  /** `AAAA-MM`. */
  protected readonly from = signal(this.current.plusMonths(-11).toIsoDate().slice(0, 7));
  protected readonly to = signal(this.current.toIsoDate().slice(0, 7));
  protected readonly ownerId = signal('');
  protected readonly accountId = signal('');
  protected readonly tab = signal<ReportTab>('expenses');
  /** Categoria escolhida na evolução (chave da série). */
  protected readonly seriesKey = signal('');

  protected readonly data = signal<PeriodReport | null>(null);
  protected readonly accounts = signal<Account[]>([]);
  protected readonly users = signal<SafeUser[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(false);

  protected readonly expenseTotal = computed(() =>
    (this.data()?.expenseCategories ?? []).reduce((sum, item) => sum + item.totalCents, 0),
  );
  protected readonly incomeTotal = computed(() =>
    (this.data()?.incomeSources ?? []).reduce((sum, item) => sum + item.totalCents, 0),
  );
  protected readonly monthCount = computed(() => this.data()?.months.length ?? 1);
  /** Maior valor do mês (receita ou despesa), para as barras da evolução. */
  protected readonly maxMonth = computed(() =>
    Math.max(
      1,
      ...(this.data()?.totals ?? []).flatMap((month) => [month.incomeCents, month.expenseCents]),
    ),
  );
  protected readonly selectedSeries = computed(
    () => this.data()?.expenseSeries.find((series) => series.key === this.seriesKey()) ?? null,
  );
  protected readonly accountOptions = computed(() =>
    this.accounts().filter((account) => account.archivedAt === null),
  );
  protected readonly accountGroups = computed(() =>
    groupAccountsByOwner(this.accountOptions(), this.users()),
  );

  public constructor() {
    void this.loadOptions();
    effect(() => {
      const query = {
        from: firstOf(this.from()),
        to: firstOf(this.to()),
        ownerId: this.ownerId(),
        accountId: this.accountId(),
      };
      untracked(() => void this.load(query));
    });
  }

  /** Média por mês do período, em centavos inteiros (o `Money` não aceita fração). */
  protected average(cents: number): number {
    return Math.round(cents / this.monthCount());
  }

  protected userName(user: SafeUser): string {
    return user.id === this.session.currentUser()?.id ? `${user.name} (você)` : user.name;
  }

  protected monthLabel(isoDate: string): string {
    return ReferenceMonth.fromIsoDate(isoDate).format();
  }

  protected shortMonth(isoDate: string): string {
    const [year, month] = isoDate.split('-');
    return `${month}/${year!.slice(2)}`;
  }

  private async loadOptions(): Promise<void> {
    try {
      const [accounts, users] = await Promise.all([
        firstValueFrom(this.api.listAccounts()),
        firstValueFrom(this.api.listUsers()),
      ]);
      this.accounts.set(accounts);
      this.users.set(users);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }

  private async load(query: {
    from: string;
    to: string;
    ownerId: string;
    accountId: string;
  }): Promise<void> {
    if (query.to < query.from) {
      this.error.set('O fim do período vem antes do início.');
      return;
    }
    const months =
      (Number(query.to.slice(0, 4)) - Number(query.from.slice(0, 4))) * 12 +
      Number(query.to.slice(5, 7)) -
      Number(query.from.slice(5, 7)) +
      1;
    if (months > REPORT_MAX_MONTHS) {
      this.error.set(`Escolha um período de até ${REPORT_MAX_MONTHS} meses.`);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const data = await firstValueFrom(
        this.api.period({
          from: query.from,
          to: query.to,
          ...(query.ownerId && { ownerId: query.ownerId }),
          ...(query.accountId && { accountId: query.accountId }),
        }),
      );
      this.data.set(data);
      if (!data.expenseSeries.some((series) => series.key === this.seriesKey())) {
        this.seriesKey.set(data.expenseSeries[0]?.key ?? '');
      }
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.loading.set(false);
    }
  }
}
