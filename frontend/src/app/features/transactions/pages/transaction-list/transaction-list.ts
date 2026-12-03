import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type Transaction, TransactionType } from '@financeiro/shared';
import {
  LucideArrowLeftRight,
  LucideChevronLeft,
  LucideChevronRight,
  LucideDownload,
  LucidePlus,
  LucideZap,
} from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { formatDay, TRANSACTION_TYPE_LABELS } from '../../transaction-labels';
import { TransactionsStore } from '../../state/transactions.store';
import { groupAccountsByOwner } from '../../../../ui/account-groups/account-groups';

@Component({
  selector: 'app-transaction-list',
  imports: [
    LucideArrowLeftRight,
    LucideChevronLeft,
    LucideChevronRight,
    LucideDownload,
    LucidePlus,
    LucideZap,
    RouterLink,
    MoneyPipe,
  ],
  templateUrl: './transaction-list.html',
})
export class TransactionList implements OnInit {
  protected readonly store = inject(TransactionsStore);
  protected readonly accountGroups = computed(() =>
    groupAccountsByOwner(this.store.accounts(), this.store.users()),
  );
  protected readonly typeLabels = TRANSACTION_TYPE_LABELS;
  protected readonly typeOptions = [
    TransactionType.EXPENSE,
    TransactionType.INCOME,
    TransactionType.ADJUSTMENT,
    TransactionType.TRANSFER,
    TransactionType.INVESTMENT_DEPOSIT,
    TransactionType.INVESTMENT_WITHDRAWAL,
    TransactionType.REFUND,
  ];
  protected readonly formatDay = formatDay;
  protected readonly errorMessageOf = errorMessageOf;
  protected readonly exporting = signal(false);
  protected readonly exportError = signal<string | null>(null);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  /** Baixa o CSV dos lançamentos com os filtros atuais (UC-62). */
  protected async exportCsv(): Promise<void> {
    this.exporting.set(true);
    this.exportError.set(null);
    try {
      const blob = await this.store.exportCsv();
      const month = this.store.filters().referenceMonth.toIsoDate().slice(0, 7);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lancamentos-${month}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      this.exportError.set(errorMessageOf(error));
    } finally {
      this.exporting.set(false);
    }
  }

  public ngOnInit(): void {
    void this.store.reload();
  }

  protected changeMonth(delta: number): void {
    void this.store.setFilters({
      referenceMonth: this.store.filters().referenceMonth.plusMonths(delta),
    });
  }

  protected setAccount(accountId: string): void {
    void this.store.setFilters({ accountId });
  }

  protected setType(type: string): void {
    void this.store.setFilters({ type: type as TransactionType | '' });
  }

  /** Espera a pessoa parar de digitar antes de buscar. */
  protected setSearch(search: string): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.store.setFilters({ search }), 300);
  }

  /** Título da linha: a subcategoria do primeiro item (+N quando dividido). */
  protected classification(transaction: Transaction): string {
    const [first, ...rest] = transaction.items;
    if (!first) return this.typeLabels[transaction.type];
    const label = this.store.subcategoryLabel(first.subcategoryId);
    return rest.length > 0 ? `${label} +${rest.length}` : label;
  }

  /** Transferências abrem a tela da transferência (as duas pontas juntas). */
  protected link(transaction: Transaction): string[] {
    if (transaction.transferId) return ['transfers', transaction.transferId];
    return [transaction.id];
  }

  protected accountLabel(transaction: Transaction): string {
    const account = this.store.account(transaction.accountId);
    if (!account) return '';
    const owner = this.store.ownerName(account);
    return owner ? `${account.nickname} · ${owner}` : account.nickname;
  }
}
