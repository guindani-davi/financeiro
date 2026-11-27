import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  CategoryKind,
  DomainExceptionCode,
  type OpenShare,
  type RefundDetail,
  type RefundLinkBody,
  RefundLinkKind,
  type RefundPurchaseItem,
  TransactionSource,
  TransactionType,
} from '@financeiro/shared';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { TransactionsStore } from '../../state/transactions.store';
import { formatDay, TRANSACTION_TYPE_LABELS } from '../../transaction-labels';

/** Vínculo em edição: o que será gravado, o rótulo e uma chave para o `track`. */
interface DraftLink extends RefundLinkBody {
  readonly key: number;
  readonly label: string;
}

const emptyTargets = {
  splitShareId: null,
  transactionItemId: null,
  personId: null,
  incomeSubcategoryId: null,
};

/** `AAAA-MM-DD` → `DD/MM/AAAA`. */
function brDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

/**
 * Distribuição de um reembolso (UC-42, UC-46): partes de uma pessoa (as mais antigas primeiro),
 * itens de uma compra (estorno sem pessoa) e o excedente como crédito da pessoa ou receita (G25).
 */
@Component({
  selector: 'app-refund-links',
  imports: [RouterLink, MoneyPipe, MoneyInput],
  templateUrl: './refund-links.html',
})
export class RefundLinks {
  private readonly router = inject(Router);
  protected readonly store = inject(TransactionsStore);
  protected readonly formatDay = formatDay;
  protected readonly typeLabels = TRANSACTION_TYPE_LABELS;

  /** Parâmetro da rota. */
  public readonly transactionId = input.required<string>();

  protected readonly detail = signal<RefundDetail | null>(null);
  protected readonly links = signal<DraftLink[]>([]);
  protected readonly personId = signal('');
  protected readonly openShares = signal<OpenShare[]>([]);
  protected readonly purchaseItems = signal<RefundPurchaseItem[] | null>(null);
  protected readonly incomeSubcategoryId = signal('');
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);
  private nextKey = 1;

  protected readonly transaction = computed(() => this.detail()?.transaction ?? null);
  protected readonly isRefund = computed(() => this.transaction()?.type === TransactionType.REFUND);
  protected readonly canEdit = computed(() => this.detail()?.canEdit === true);
  protected readonly distributed = computed(() =>
    this.links().reduce((sum, link) => sum + link.amountCents, 0),
  );
  protected readonly remaining = computed(
    () => (this.transaction()?.amountCents ?? 0) - this.distributed(),
  );
  protected readonly problem = computed(() => {
    if (this.links().some((link) => !(link.amountCents > 0))) {
      return 'Cada vínculo precisa de um valor maior que zero.';
    }
    return this.remaining() < 0 ? 'Os vínculos passam do valor do reembolso.' : null;
  });

  protected readonly person = computed(() =>
    this.store.people().find((candidate) => candidate.id === this.personId()),
  );
  protected readonly incomeOptions = computed(() =>
    this.store.subcategoryOptions(CategoryKind.INCOME, false),
  );

  /** Vinculado nesta versão salva, por alvo (para devolver o que já é deste reembolso). */
  private readonly savedAmounts = computed(() => {
    const amounts = new Map<string, number>();
    for (const link of this.detail()?.links ?? []) {
      const target = link.splitShareId ?? link.transactionItemId;
      if (target) amounts.set(target, (amounts.get(target) ?? 0) + link.amountCents);
    }
    return amounts;
  });

  public constructor() {
    effect(() => {
      const id = this.transactionId();
      untracked(() => void this.load(id));
    });
    // Receita padrão do excedente: Outras receitas › Outros.
    effect(() => {
      const options = this.incomeOptions();
      untracked(() => {
        if (this.incomeSubcategoryId() || options.length === 0) return;
        const others =
          options.find(
            (option) =>
              option.categoryName === 'Outras receitas' && option.subcategory.name === 'Outros',
          ) ?? options[0]!;
        this.incomeSubcategoryId.set(others.subcategory.id);
      });
    });
  }

  /** O que ainda falta numa parte, sem contar o que este reembolso já está pondo nela. */
  protected shareOpen(share: OpenShare): number {
    return (
      share.expectedAmountCents -
      share.receivedAmountCents -
      share.writtenOffAmountCents +
      (this.savedAmounts().get(share.splitShareId) ?? 0) -
      this.draftAmount(share.splitShareId)
    );
  }

  protected itemOpen(item: RefundPurchaseItem): number {
    return (
      item.coupleAmountCents - item.refundedAmountCents - this.draftAmount(item.transactionItemId)
    );
  }

  protected async selectPerson(personId: string): Promise<void> {
    this.personId.set(personId);
    this.openShares.set([]);
    if (!personId) return;
    try {
      const shares = await this.store.openShares(personId);
      // Das mais antigas para as mais novas (UC-42).
      this.openShares.set(
        [...shares].sort(
          (a, b) =>
            a.transactionDate.localeCompare(b.transactionDate) ||
            a.splitShareId.localeCompare(b.splitShareId),
        ),
      );
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }

  protected addShare(share: OpenShare): void {
    const amount = Math.min(this.shareOpen(share), this.remaining());
    if (amount <= 0) return;
    const name = this.person()?.name ?? 'Pessoa';
    this.addLink(
      RefundLinkKind.SHARE,
      { splitShareId: share.splitShareId },
      amount,
      `${name} · ${share.subcategoryName} · ${share.description} (${brDate(share.transactionDate)})`,
    );
  }

  /** Quita as partes da pessoa das mais antigas para as mais novas, até o que falta. */
  protected fillOldest(): void {
    for (const share of this.openShares()) {
      if (this.remaining() <= 0) break;
      this.addShare(share);
    }
  }

  protected async showPurchases(): Promise<void> {
    const transaction = this.transaction();
    if (!transaction) return;
    try {
      this.purchaseItems.set(await this.store.refundPurchaseItems(transaction.id));
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }

  protected addItem(item: RefundPurchaseItem): void {
    const amount = Math.min(this.itemOpen(item), this.remaining());
    if (amount <= 0) return;
    this.addLink(
      RefundLinkKind.ITEM,
      { transactionItemId: item.transactionItemId },
      amount,
      `${item.subcategoryName} · ${item.description} (${brDate(item.transactionDate)})`,
    );
  }

  protected addCredit(): void {
    const person = this.person();
    if (!person || this.remaining() <= 0) return;
    this.addLink(
      RefundLinkKind.CREDIT,
      { personId: person.id },
      this.remaining(),
      `Crédito de ${person.name}`,
    );
  }

  protected addIncome(): void {
    const subcategoryId = this.incomeSubcategoryId();
    if (!subcategoryId || this.remaining() <= 0) return;
    this.addLink(
      RefundLinkKind.INCOME,
      { incomeSubcategoryId: subcategoryId },
      this.remaining(),
      this.store.subcategoryLabel(subcategoryId),
    );
  }

  protected setAmount(key: number, amountCents: number | null): void {
    this.links.update((links) =>
      links.map((link) => (link.key === key ? { ...link, amountCents: amountCents ?? 0 } : link)),
    );
  }

  protected removeLink(key: number): void {
    this.links.update((links) => links.filter((link) => link.key !== key));
  }

  protected async save(): Promise<void> {
    const transaction = this.transaction();
    if (!transaction || this.problem()) return;
    await this.run(async () => {
      const detail = await this.store.saveRefundLinks(
        transaction,
        this.links().map(({ key: _key, label: _label, ...link }) => link),
      );
      this.apply(detail);
      this.notice.set(
        this.links().length === 0 ? 'Reembolso desvinculado.' : 'Distribuição salva.',
      );
    });
  }

  /** Receita importada a revisar: vira reembolso (a revisão, UC-23). */
  protected async makeRefund(): Promise<void> {
    const transaction = this.transaction();
    if (!transaction) return;
    await this.run(async () => {
      await this.store.review(transaction.id, {
        type: TransactionType.REFUND,
        referenceMonth: transaction.referenceMonth,
        description: transaction.description,
        items: [],
        updatedAt: transaction.updatedAt,
      });
      await this.load(transaction.id);
    });
  }

  protected canBecomeRefund(): boolean {
    const transaction = this.transaction();
    return (
      transaction !== null &&
      transaction.source === TransactionSource.OPEN_FINANCE &&
      transaction.amountCents > 0 &&
      this.canEdit()
    );
  }

  protected done(): Promise<boolean> {
    return this.router.navigateByUrl('/transactions');
  }

  private addLink(
    kind: RefundLinkKind,
    target: Partial<RefundLinkBody>,
    amountCents: number,
    label: string,
  ): void {
    const existing = this.links().find(
      (link) =>
        link.kind === kind &&
        link.splitShareId === (target.splitShareId ?? null) &&
        link.transactionItemId === (target.transactionItemId ?? null) &&
        link.personId === (target.personId ?? null) &&
        link.incomeSubcategoryId === (target.incomeSubcategoryId ?? null),
    );
    if (existing) {
      this.setAmount(existing.key, existing.amountCents + amountCents);
      return;
    }
    this.links.update((links) => [
      ...links,
      { ...emptyTargets, ...target, kind, amountCents, label, key: this.nextKey++ },
    ]);
  }

  private draftAmount(target: string): number {
    return this.links()
      .filter((link) => link.splitShareId === target || link.transactionItemId === target)
      .reduce((sum, link) => sum + link.amountCents, 0);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessageOf(error));
      const transaction = this.transaction();
      if (
        transaction &&
        error instanceof ApiError &&
        error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)
      ) {
        await this.load(transaction.id);
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async load(id: string): Promise<void> {
    try {
      this.apply(await this.store.refund(id));
    } catch (error) {
      this.loadError.set(errorMessageOf(error));
    }
  }

  private apply(detail: RefundDetail): void {
    this.detail.set(detail);
    this.links.set(detail.links.map(({ id: _id, ...link }) => ({ ...link, key: this.nextKey++ })));
    // Partes e itens mudaram de "em aberto": recarrega o que estiver aberto na tela.
    if (this.personId()) void this.selectPerson(this.personId());
    if (this.purchaseItems() !== null) void this.showPurchases();
  }
}
