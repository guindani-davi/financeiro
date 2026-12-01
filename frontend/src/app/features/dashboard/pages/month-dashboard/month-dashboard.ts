import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AccountBalance } from '@financeiro/shared';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { SessionStore } from '../../../../core/session/session.store';
import { dayMonth } from '../../../planning/planning-labels';
import { DashboardStore } from '../../state/dashboard.store';

/** Início: painel do mês por competência (UC-60, versão simples). */
@Component({
  selector: 'app-month-dashboard',
  imports: [LucideChevronLeft, LucideChevronRight, RouterLink, MoneyPipe],
  templateUrl: './month-dashboard.html',
})
export class MonthDashboardPage {
  protected readonly store = inject(DashboardStore);
  protected readonly user = inject(SessionStore).currentUser;
  protected readonly errorMessageOf = errorMessageOf;
  protected readonly dayMonth = dayMonth;

  /** Contas agrupadas por dono, na ordem em que vieram (dono primeiro, casal por último). */
  protected readonly accountGroups = computed(() => {
    const groups = new Map<string, AccountBalance[]>();
    for (const account of this.store.dashboard()?.accounts ?? []) {
      const list = groups.get(account.ownerName) ?? [];
      list.push(account);
      groups.set(account.ownerName, list);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => (a === 'Casal' ? 1 : b === 'Casal' ? -1 : a.localeCompare(b, 'pt-BR')))
      .map(([owner, accounts]) => ({
        owner,
        accounts,
        totalCents: accounts.reduce((sum, account) => sum + account.balanceCents, 0),
      }));
  });

  protected barWidth(totalCents: number): string {
    return `${Math.max(2, Math.round((totalCents / this.store.largestExpense()) * 100))}%`;
  }
}
