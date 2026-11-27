import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  CategoryKind,
  DomainExceptionCode,
  Money,
  REVIEW_TRANSACTION_TYPES,
  type ReviewTransactionType,
  type SplitShare,
  ReviewStatus,
  type Transaction,
  TransactionSource,
  TransactionType,
} from '@financeiro/shared';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { SessionStore } from '../../../../core/session/session.store';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { SplitEditor, sharesProblem } from '../../../../ui/split-editor/split-editor';
import { TransactionsStore } from '../../state/transactions.store';
import { formatDay, TRANSACTION_TYPE_LABELS } from '../../transaction-labels';
import { TransactionAttachments } from '../transaction-form/transaction-attachments';

interface ItemRow {
  readonly key: number;
  /** Item que já existe: mantém o id e os reembolsos vinculados a ele. */
  readonly id?: string;
  readonly subcategoryId: string;
  readonly amountCents: number | null;
  readonly notes: string;
  /** Rateio com pessoas (UC-41). */
  readonly shares: SplitShare[];
}

/**
 * Revisão de uma transação importada (UC-23). Conta, data e valor são do banco e ficam
 * travados (G12); a pessoa confirma o tipo, divide em itens, ajusta competência e descrição.
 */
@Component({
  selector: 'app-transaction-review',
  imports: [RouterLink, MoneyPipe, MoneyInput, SplitEditor, TransactionAttachments],
  templateUrl: './transaction-review.html',
})
export class TransactionReview {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  protected readonly store = inject(TransactionsStore);
  protected readonly typeLabels = TRANSACTION_TYPE_LABELS;
  protected readonly formatDay = formatDay;
  protected readonly ReviewStatus = ReviewStatus;

  /** Parâmetro da rota. */
  public readonly transactionId = input.required<string>();

  protected readonly original = signal<Transaction | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly showItemsProblem = signal(false);

  protected readonly type = signal<ReviewTransactionType>(TransactionType.EXPENSE);
  /** `AAAA-MM`, como o `<input type="month">`. */
  protected readonly month = signal('');
  protected readonly description = signal('');
  protected readonly items = signal<ItemRow[]>([]);
  private nextKey = 1;

  /** Despesa só para saídas, receita e reembolso só para entradas; os outros servem aos dois. */
  protected readonly typeOptions = computed(() => {
    const amount = this.original()?.amountCents ?? 0;
    return REVIEW_TRANSACTION_TYPES.filter(
      (type) =>
        (type !== TransactionType.EXPENSE || amount < 0) &&
        (type !== TransactionType.INCOME || amount > 0) &&
        (type !== TransactionType.REFUND || amount > 0),
    );
  });

  protected readonly takesItems = computed(
    () => this.type() === TransactionType.EXPENSE || this.type() === TransactionType.INCOME,
  );

  protected readonly subcategoryOptions = computed(() => {
    const keep = this.original()?.items.map((item) => item.subcategoryId) ?? [];
    return this.store.subcategoryOptions(
      this.type() === TransactionType.INCOME ? CategoryKind.INCOME : CategoryKind.EXPENSE,
      true,
      keep,
    );
  });

  protected readonly total = computed(() => Math.abs(this.original()?.amountCents ?? 0));
  protected readonly remainder = computed(
    () => this.total() - this.items().reduce((sum, item) => sum + (item.amountCents ?? 0), 0),
  );
  protected readonly remainderLabel = computed(() =>
    Money.fromCents(Math.abs(this.remainder())).format(),
  );

  protected readonly itemsProblem = computed(() => {
    if (!this.takesItems()) return null;
    if (this.items().some((item) => !item.subcategoryId))
      return 'Escolha a subcategoria de cada item.';
    if (this.items().some((item) => !item.amountCents || item.amountCents <= 0)) {
      return 'Informe o valor de cada item.';
    }
    if (this.remainder() !== 0) {
      return this.remainder() > 0
        ? `Faltam ${this.remainderLabel()} para fechar o valor do banco.`
        : `Os itens passam ${this.remainderLabel()} do valor do banco.`;
    }
    for (const item of this.items()) {
      const problem = sharesProblem(item.amountCents, item.shares);
      if (problem) return problem;
    }
    return null;
  });

  /** Rateio só em despesa e fora da mesada (G23). */
  protected canSplit(item: ItemRow): boolean {
    if (this.type() !== TransactionType.EXPENSE || !item.subcategoryId) return false;
    const option = this.subcategoryOptions().find(
      (candidate) => candidate.subcategory.id === item.subcategoryId,
    );
    return option !== undefined && !option.subcategory.isPrivate;
  }

  /** Parcela de compra: o rateio vale para as outras parcelas (UC-41). */
  protected readonly isInstallment = computed(() => (this.original()?.installmentCount ?? 0) > 1);

  protected readonly account = computed(() => {
    const original = this.original();
    return original ? this.store.account(original.accountId) : undefined;
  });

  /** Parâmetros de "Criar regra a partir desta": o que o banco mandou e o que está escolhido. */
  protected readonly ruleParams = computed(() => {
    const original = this.original();
    if (!original) return {};
    const subcategories = this.items()
      .map((item) => item.subcategoryId)
      .filter(Boolean);
    return {
      description: original.originalDescription,
      accountId: original.accountId,
      direction: original.amountCents < 0 ? 'out' : 'in',
      type: this.type(),
      ...(original.providerCategory && { providerCategory: original.providerCategory }),
      ...(original.counterparty?.document && { document: original.counterparty.document }),
      ...(subcategories.length === 1 && { subcategoryId: subcategories[0] }),
    };
  });

  /** Só o dono da conta revisa e edita (G1); para os outros, a tela é só leitura. */
  protected readonly canEdit = computed(() => {
    const owner = this.account()?.ownerId;
    return owner !== undefined && owner === this.session.currentUser()?.id;
  });

  public constructor() {
    effect(() => {
      const id = this.transactionId();
      untracked(() => void this.load(id));
    });
  }

  protected setType(type: ReviewTransactionType): void {
    this.type.set(type);
    // Subcategorias de despesa não servem para receita; os outros tipos não levam itens.
    this.items.set(
      type === TransactionType.EXPENSE || type === TransactionType.INCOME
        ? [this.newItem(this.total())]
        : [],
    );
  }

  protected addItem(): void {
    const remainder = this.remainder();
    this.items.update((items) => [...items, this.newItem(remainder > 0 ? remainder : null)]);
  }

  protected removeItem(key: number): void {
    this.items.update((items) => items.filter((item) => item.key !== key));
  }

  protected updateItem(key: number, changes: Partial<ItemRow>): void {
    this.items.update((items) =>
      items.map((item) => (item.key === key ? { ...item, ...changes } : item)),
    );
  }

  protected async save(): Promise<void> {
    const original = this.original();
    if (!original) return;
    if (this.itemsProblem()) {
      this.showItemsProblem.set(true);
      return;
    }
    const description = this.description().trim();
    if (!description || !/^\d{4}-\d{2}$/.test(this.month())) {
      this.serverError.set('Preencha a descrição e a competência.');
      return;
    }
    this.busy.set(true);
    this.serverError.set(null);
    try {
      await this.store.review(original.id, {
        type: this.type(),
        referenceMonth: `${this.month()}-01`,
        description,
        items: this.takesItems()
          ? this.items().map((item) => ({
              ...(item.id && { id: item.id }),
              subcategoryId: item.subcategoryId,
              amountCents: item.amountCents ?? 0,
              notes: item.notes.trim() || null,
              shares: this.canSplit(item) ? item.shares : [],
            }))
          : [],
        updatedAt: original.updatedAt,
      });
      // Reembolso: em seguida, para onde vai o valor (UC-42).
      await this.router.navigateByUrl(
        this.type() === TransactionType.REFUND
          ? `/transactions/${original.id}/refund`
          : original.reviewStatus === ReviewStatus.PENDING
            ? '/transactions/inbox'
            : '/transactions',
      );
    } catch (error) {
      this.serverError.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        void this.load(original.id);
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async load(id: string): Promise<void> {
    try {
      const transaction = await this.store.get(id);
      if (transaction.source !== TransactionSource.OPEN_FINANCE) {
        await this.router.navigate(['/transactions', id], { replaceUrl: true });
        return;
      }
      this.original.set(transaction);
      this.type.set(transaction.type as ReviewTransactionType);
      this.month.set(transaction.referenceMonth.slice(0, 7));
      this.description.set(transaction.description);
      this.items.set(
        transaction.items.length > 0
          ? transaction.items.map((item) => ({
              key: this.nextKey++,
              id: item.id,
              subcategoryId: item.subcategoryId,
              amountCents: item.amountCents,
              notes: item.notes ?? '',
              shares: item.shares.map((share) => ({ ...share })),
            }))
          : transaction.hasItems()
            ? [this.newItem(Math.abs(transaction.amountCents))]
            : [],
      );
    } catch (error) {
      this.loadError.set(errorMessageOf(error));
    }
  }

  private newItem(amountCents: number | null): ItemRow {
    return { key: this.nextKey++, subcategoryId: '', amountCents, notes: '', shares: [] };
  }
}
