import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CategoryKind,
  DomainExceptionCode,
  MatchKind,
  type MatchSuggestion,
  type OccurrenceSuggestion,
  type RefundSuggestion,
  RefundSuggestionKind,
  type Transaction,
  TransactionType,
} from '@financeiro/shared';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { TransactionsStore } from '../../state/transactions.store';
import { formatDay, TRANSACTION_TYPE_LABELS } from '../../transaction-labels';

/** O que a seleção atual permite fazer em lote. */
type BatchMode =
  | { readonly kind: 'subcategory'; readonly categoryKind: CategoryKind }
  | { readonly kind: 'confirm' }
  | { readonly kind: 'mixed' }
  | { readonly kind: 'none' };

/**
 * Caixa de entrada (UC-23): importadas ainda não revisadas das contas de quem vê. Cada uma abre
 * a revisão; em lote, a mesma subcategoria para várias despesas (ou receitas) ou confirmar as que
 * não levam itens.
 */
@Component({
  selector: 'app-inbox',
  imports: [RouterLink, MoneyPipe],
  templateUrl: './inbox.html',
})
export class Inbox implements OnInit {
  protected readonly store = inject(TransactionsStore);
  protected readonly typeLabels = TRANSACTION_TYPE_LABELS;
  protected readonly formatDay = formatDay;

  protected readonly items = signal<Transaction[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly batchSubcategory = signal('');
  protected readonly suggestions = signal<MatchSuggestion[]>([]);
  protected readonly MatchKind = MatchKind;
  protected readonly billSuggestions = signal<OccurrenceSuggestion[]>([]);
  protected readonly refundSuggestions = signal<RefundSuggestion[]>([]);
  protected readonly RefundSuggestionKind = RefundSuggestionKind;

  protected readonly selectedItems = computed(() =>
    this.items().filter((item) => this.selected().has(item.id)),
  );

  protected readonly batchMode = computed<BatchMode>(() => {
    const items = this.selectedItems();
    if (items.length === 0) return { kind: 'none' };
    const types = new Set(items.map((item) => item.type));
    if (types.size === 1 && types.has(TransactionType.EXPENSE)) {
      return { kind: 'subcategory', categoryKind: CategoryKind.EXPENSE };
    }
    if (types.size === 1 && types.has(TransactionType.INCOME)) {
      return { kind: 'subcategory', categoryKind: CategoryKind.INCOME };
    }
    if (items.every((item) => !item.hasItems())) return { kind: 'confirm' };
    return { kind: 'mixed' };
  });

  /** Contas importadas são sempre de quem vê: as privadas (mesada) valem. */
  protected readonly batchOptions = computed(() => {
    const mode = this.batchMode();
    return mode.kind === 'subcategory'
      ? this.store.subcategoryOptions(mode.categoryKind, true)
      : [];
  });

  public ngOnInit(): void {
    void this.load();
  }

  protected isSelected(id: string): boolean {
    return this.selected().has(id);
  }

  protected toggle(id: string): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    this.batchSubcategory.set('');
  }

  protected toggleAll(): void {
    const all = this.items().length > 0 && this.selected().size === this.items().length;
    this.selected.set(all ? new Set() : new Set(this.items().map((item) => item.id)));
    this.batchSubcategory.set('');
  }

  protected accountLabel(transaction: Transaction): string {
    return this.store.account(transaction.accountId)?.nickname ?? '';
  }

  protected matchTitle(suggestion: MatchSuggestion): string {
    switch (suggestion.kind) {
      case MatchKind.TRANSFER:
        return 'Transferência entre contas';
      case MatchKind.CARD_BILL_PAYMENT:
        return 'Pagamento de fatura';
      case MatchKind.MANUAL_DUPLICATE:
        return 'Já lançado à mão';
    }
  }

  protected matchHint(suggestion: MatchSuggestion): string {
    switch (suggestion.kind) {
      case MatchKind.TRANSFER:
        return 'As duas pontas viram uma transferência (não contam como despesa nem receita).';
      case MatchKind.CARD_BILL_PAYMENT:
        return 'Saída da conta e crédito no cartão: um pagamento só, que não conta como despesa.';
      case MatchKind.MANUAL_DUPLICATE:
        return 'O lançado do banco herda subcategorias, descrição e comprovantes; o manual sai.';
    }
  }

  protected acceptMatch(suggestion: MatchSuggestion): Promise<void> {
    return this.runMatch(() => this.store.acceptMatch(suggestion), 'Sugestão aceita.');
  }

  protected dismissMatch(suggestion: MatchSuggestion): Promise<void> {
    return this.runMatch(() => this.store.dismissMatch(suggestion), 'Sugestão ignorada.');
  }

  protected acceptBill(suggestion: OccurrenceSuggestion): Promise<void> {
    return this.runMatch(
      () => this.store.acceptOccurrence(suggestion),
      `“${suggestion.occurrence.name}” ficou paga.`,
    );
  }

  protected dismissBill(suggestion: OccurrenceSuggestion): Promise<void> {
    return this.runMatch(() => this.store.dismissOccurrence(suggestion), 'Sugestão ignorada.');
  }

  /** Total que a sugestão distribui. */
  protected refundSuggestionTotal(suggestion: RefundSuggestion): number {
    return suggestion.links.reduce((sum, link) => sum + link.amountCents, 0);
  }

  protected acceptRefund(suggestion: RefundSuggestion): Promise<void> {
    return this.runMatch(async () => {
      await this.store.acceptRefundSuggestion(suggestion);
    }, 'Reembolso vinculado.');
  }

  protected dismissRefund(suggestion: RefundSuggestion): Promise<void> {
    return this.runMatch(
      () => this.store.dismissRefundSuggestion(suggestion),
      'Sugestão ignorada.',
    );
  }

  private async runMatch(action: () => Promise<void>, message: string): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await action();
      this.notice.set(message);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
      await this.load();
    }
  }

  protected async applyRules(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const { classified, reviewed } = await this.store.applyRules();
      this.notice.set(
        classified === 0
          ? 'Nenhum lançamento casou com as regras.'
          : `${classified} classificado(s) pelas regras; ${reviewed} já saíram daqui.`,
      );
      await this.load();
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async applyBatch(): Promise<void> {
    const mode = this.batchMode();
    const subcategoryId = mode.kind === 'subcategory' ? this.batchSubcategory() : null;
    if (mode.kind === 'subcategory' && !subcategoryId) return;
    if (mode.kind !== 'subcategory' && mode.kind !== 'confirm') return;
    const transactions = this.selectedItems().map((item) => ({
      id: item.id,
      updatedAt: item.updatedAt,
    }));
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const { reviewed } = await this.store.reviewBatch({ transactions, subcategoryId });
      this.notice.set(
        reviewed === 1 ? '1 lançamento revisado.' : `${reviewed} lançamentos revisados.`,
      );
      await this.load();
    } catch (error) {
      this.error.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        await this.load();
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const [page, suggestions, bills, refunds] = await Promise.all([
        this.store.inbox(),
        this.store.matches(),
        this.store.occurrenceSuggestions(),
        this.store.refundSuggestions(),
      ]);
      this.suggestions.set(suggestions);
      this.billSuggestions.set(bills);
      this.refundSuggestions.set(refunds);
      this.items.set(page.items);
      this.total.set(page.total);
      this.selected.set(new Set());
      this.batchSubcategory.set('');
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.loading.set(false);
    }
  }
}
