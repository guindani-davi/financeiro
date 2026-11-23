import { Component, inject, type OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BankStatus, ReviewStatus, type Transaction, TransactionType } from '@financeiro/shared';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { formatDay, TRANSACTION_TYPE_LABELS } from '../../transaction-labels';
import { TransactionsStore } from '../../state/transactions.store';

@Component({
  selector: 'app-transaction-list',
  imports: [RouterLink, MoneyPipe],
  templateUrl: './transaction-list.html',
})
export class TransactionList implements OnInit {
  protected readonly store = inject(TransactionsStore);
  protected readonly typeLabels = TRANSACTION_TYPE_LABELS;
  protected readonly typeOptions = [
    TransactionType.EXPENSE,
    TransactionType.INCOME,
    TransactionType.ADJUSTMENT,
    TransactionType.CARD_BILL_PAYMENT,
    TransactionType.INVESTMENT_DEPOSIT,
    TransactionType.INVESTMENT_WITHDRAWAL,
    TransactionType.REFUND,
  ];
  protected readonly formatDay = formatDay;
  protected readonly BankStatus = BankStatus;
  protected readonly ReviewStatus = ReviewStatus;
  protected readonly errorMessageOf = errorMessageOf;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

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
    return transaction.transferId ? ['transfers', transaction.transferId] : [transaction.id];
  }

  protected accountLabel(transaction: Transaction): string {
    const account = this.store.account(transaction.accountId);
    if (!account) return '';
    const owner = this.store.ownerName(account);
    return owner ? `${account.nickname} · ${owner}` : account.nickname;
  }
}
