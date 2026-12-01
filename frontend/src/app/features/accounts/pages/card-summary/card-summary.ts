import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { type CardBill, CardBillStatus, cardBillMonth, ReferenceMonth } from '@financeiro/shared';
import { LucideChevronLeft } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { IAccountsApi } from '../../data/i.accounts.api';
import { todayInSaoPaulo } from '../../../investments/investment-labels';
import { MoneyValue } from '../../../../ui/money/money';
import { AccountsStore } from '../../state/accounts.store';

const STATUS_LABELS: Readonly<Record<CardBillStatus, string>> = {
  [CardBillStatus.OPEN]: 'Aberta',
  [CardBillStatus.PAID]: 'Paga',
  [CardBillStatus.PARTIALLY_PAID]: 'Paga em parte',
  [CardBillStatus.UNPAID]: 'Em aberto',
};

/**
 * Faturas e parcelamentos de um cartão (UC-18): as faturas que o app calcula pelos lançamentos
 * (os pagamentos quitam as mais antigas primeiro), as compras parceladas com as parcelas que
 * faltam e o saldo futuro comprometido.
 */
@Component({
  selector: 'app-card-summary',
  imports: [LucideChevronLeft, RouterLink, MoneyPipe, MoneyValue, DatePipe],
  templateUrl: './card-summary.html',
})
export class CardSummaryPage {
  private readonly api = inject(IAccountsApi);
  protected readonly store = inject(AccountsStore);
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly Status = CardBillStatus;
  protected readonly errorMessageOf = errorMessageOf;

  public readonly accountId = input.required<string>();

  protected readonly summary = rxResource({
    params: () => this.accountId(),
    stream: ({ params }) => this.api.getCardSummary(params),
  });

  protected readonly account = computed(() =>
    this.store.accounts().find((account) => account.id === this.accountId()),
  );

  /** A fatura do ciclo de hoje (a que está recebendo as compras). */
  protected readonly currentMonth = computed<string | null>(() => {
    const data = this.summary.value();
    if (!data || data.closingDay === null || data.dueDay === null) return null;
    return cardBillMonth(todayInSaoPaulo(), data.closingDay, data.dueDay);
  });

  protected readonly currentBill = computed<CardBill | null>(
    () =>
      this.summary.value()?.bills.find((bill) => bill.referenceMonth === this.currentMonth()) ??
      null,
  );

  protected monthLabel(isoDate: string): string {
    return ReferenceMonth.fromIsoDate(isoDate).format();
  }
}
