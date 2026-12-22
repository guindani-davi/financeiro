import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import {
  AccountType,
  AdjustmentDirection,
  cardBillDates,
  cardBillMonth,
  CardCompetence,
  cardCompetenceMonth,
  CategoryKind,
  DomainExceptionCode,
  HistoryKind,
  type ManualTransactionType,
  Money,
  type OccurrenceSuggestion,
  type Transaction,
  TransactionType,
} from '@financeiro/shared';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { CardCompetenceService } from '../../../../core/preferences/card-competence.service';
import { SessionStore } from '../../../../core/session/session.store';
import { FieldError } from '../../../../ui/field-error/field-error';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { SplitEditor } from '../../../../ui/split-editor/split-editor';
import { LucideChevronLeft, LucidePlus } from '@lucide/angular';
import {
  createTransactionForm,
  emptyTransactionForm,
  formToBody,
  type ItemRow,
  itemsProblem,
  takesItems,
  type TransactionFormModel,
  transactionToForm,
} from '../../forms/transaction.form';
import { TRANSACTION_TYPE_LABELS } from '../../transaction-labels';
import { TransactionsStore } from '../../state/transactions.store';
import { TransactionAttachments } from './transaction-attachments';
import { RecordHistory } from '../../../history/record-history';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';
import { groupByCategory } from '../../../../ui/category-groups/category-groups';
import { groupAccountsByOwner } from '../../../../ui/account-groups/account-groups';

function todayInSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

/** Lançamento manual (rota `new`) e edição (rota `:transactionId`), com divisão em itens. */
const MONTH_NAME = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });

@Component({
  selector: 'app-transaction-form',
  imports: [
    LucidePlus,
    LucideChevronLeft,
    RecordHistory,
    FormField,
    FormRoot,
    RouterLink,
    FieldError,
    MoneyInput,
    SplitEditor,
    TransactionAttachments,
  ],
  templateUrl: './transaction-form.html',
})
export class TransactionForm {
  private readonly confirm = inject(ConfirmService);
  protected readonly HistoryKind = HistoryKind;
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  private readonly competence = inject(CardCompetenceService);
  protected readonly store = inject(TransactionsStore);

  /** Parâmetro da rota; ausente no lançamento novo. */
  public readonly transactionId = input<string>();

  protected readonly types: { value: ManualTransactionType; label: string }[] = [
    { value: TransactionType.EXPENSE, label: TRANSACTION_TYPE_LABELS[TransactionType.EXPENSE] },
    { value: TransactionType.INCOME, label: TRANSACTION_TYPE_LABELS[TransactionType.INCOME] },
    {
      value: TransactionType.ADJUSTMENT,
      label: TRANSACTION_TYPE_LABELS[TransactionType.ADJUSTMENT],
    },
    { value: TransactionType.REFUND, label: TRANSACTION_TYPE_LABELS[TransactionType.REFUND] },
  ];
  protected readonly directions = AdjustmentDirection;

  protected readonly original = signal<Transaction | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly busy = signal(false);
  /**
   * Depois de salvar: contas da casa do mês que este lançamento pode pagar (UC-32). Enquanto
   * houver alguma, a tela pergunta antes de voltar para a lista.
   */
  protected readonly paysBills = signal<OccurrenceSuggestion[]>([]);
  protected readonly showItemsProblem = signal(false);

  private nextKey = 1;
  /** Mês que o formulário preencheu sozinho; se a pessoa trocar, deixa de acompanhar a data. */
  private autoMonth: string | null;

  protected readonly model = signal<TransactionFormModel>(emptyTransactionForm(todayInSaoPaulo()));
  protected readonly items = signal<ItemRow[]>([this.newItem()]);
  protected readonly transactionForm = createTransactionForm(this.model, () => this.save());

  protected readonly isEdit = computed(() => this.transactionId() !== undefined);
  protected readonly isAdjustment = computed(
    () => this.model().type === TransactionType.ADJUSTMENT,
  );
  protected readonly hasItems = computed(() => takesItems(this.model().type));
  /** Compra parcelada (UC-18): 1 = à vista. */
  protected readonly installments = signal(1);
  /** Parcelar: só ao lançar uma despesa no cartão. */
  protected readonly canInstall = computed(
    () =>
      !this.isEdit() &&
      this.model().type === TransactionType.EXPENSE &&
      this.store.account(this.model().accountId)?.type === AccountType.CREDIT_CARD,
  );
  protected readonly installmentLabel = computed(() => {
    const count = this.installments();
    const total = this.model().amountCents ?? 0;
    if (count < 2 || total <= 0) return null;
    const base = Math.floor(total / count);
    const first = total - base * (count - 1);
    const each = `${count}× de ${Money.fromCents(base).format()}`;
    return first === base ? each : `${each} (a primeira de ${Money.fromCents(first).format()})`;
  });
  /** No cartão, o campo de mês é a fatura (UC-18). */
  protected readonly cardAccount = computed(() => {
    const account = this.store.account(this.model().accountId);
    return account?.type === AccountType.CREDIT_CARD &&
      account.closingDay !== null &&
      account.dueDay !== null
      ? account
      : null;
  });
  /** "Vence em 08/01 · conta em dezembro": a competência só quando se sabe a escolha do dono. */
  protected readonly billHint = computed(() => {
    const card = this.cardAccount();
    const month = this.model().referenceMonth;
    if (!card || month.length !== 7) return null;
    const bill = `${month}-01`;
    const { dueDate } = cardBillDates(bill, card.closingDay!, card.dueDay!);
    const due = `Vence em ${dueDate.slice(8, 10)}/${dueDate.slice(5, 7)}`;
    const userId = this.session.currentUser()?.id;
    const mode =
      card.ownerId === null
        ? CardCompetence.DUE_MONTH
        : card.ownerId === userId
          ? this.competence.mode()
          : null;
    if (mode === null) return due;
    const counts = MONTH_NAME.format(new Date(`${cardCompetenceMonth(bill, mode)}T00:00:00Z`));
    return `${due} · conta em ${counts}`;
  });
  protected readonly isSavedRefund = computed(
    () => this.original()?.type === TransactionType.REFUND,
  );

  /** Transferências e lançamentos de contas de outro dono abrem só para leitura. */
  protected readonly readOnlyReason = computed(() => {
    const original = this.original();
    if (!original) return null;
    if (original.type === TransactionType.TRANSFER) {
      return 'Esta é uma ponta de transferência: edite pela tela da transferência';
    }
    if (
      original.type === TransactionType.INVESTMENT_DEPOSIT ||
      original.type === TransactionType.INVESTMENT_WITHDRAWAL
    ) {
      return 'Este é um aporte ou resgate: corrija ou exclua em Patrimônio › Investimentos';
    }
    const owner = this.store.account(original.accountId)?.ownerId;
    if (owner && owner !== this.session.currentUser()?.id) {
      return 'Só o dono da conta pode editar ou excluir este lançamento';
    }
    return null;
  });

  /** Contas ativas em que quem está logado pode lançar (G1) e, na edição, a atual. */
  protected readonly accountOptions = computed(() => {
    const me = this.session.currentUser()?.id;
    const currentId = this.original()?.accountId;
    return this.store
      .accounts()
      .filter(
        (account) =>
          account.id === currentId ||
          (account.isActive() &&
            account.type !== AccountType.INVESTMENT &&
            account.type !== AccountType.FINANCING &&
            (account.ownerId === null || account.ownerId === me)),
      );
  });

  protected readonly accountGroups = computed(() =>
    groupAccountsByOwner(this.accountOptions(), this.store.users()),
  );

  protected readonly subcategoryOptions = computed(() => {
    const type = this.model().type;
    if (type !== TransactionType.EXPENSE && type !== TransactionType.INCOME) return [];
    const account = this.store.account(this.model().accountId);
    const keep = this.original()?.items.map((item) => item.subcategoryId) ?? [];
    return this.store.subcategoryOptions(
      type === TransactionType.EXPENSE ? CategoryKind.EXPENSE : CategoryKind.INCOME,
      account ? !account.isShared() : true,
      keep,
    );
  });

  protected readonly subcategoryGroups = computed(() => groupByCategory(this.subcategoryOptions()));

  protected readonly itemsTotal = computed(() =>
    this.items().reduce((sum, item) => sum + (item.amountCents ?? 0), 0),
  );
  protected readonly remainder = computed(
    () => (this.model().amountCents ?? 0) - this.itemsTotal(),
  );
  protected readonly remainderLabel = computed(() =>
    Money.fromCents(Math.abs(this.remainder())).format(),
  );
  protected readonly itemsMessage = computed(() => itemsProblem(this.model(), this.items()));

  public constructor() {
    void this.competence.load();
    this.autoMonth = this.model().referenceMonth;

    // A competência acompanha a data (no cartão, o mês da fatura), até a pessoa escolher outra.
    effect(() => {
      const { transactionDate: date, accountId } = this.model();
      const account = this.store.account(accountId);
      untracked(() => {
        const month =
          date.length === 10 && account?.closingDay != null && account.dueDay != null
            ? cardBillMonth(date, account.closingDay, account.dueDay).slice(0, 7)
            : date.slice(0, 7);
        if (
          date.length === 10 &&
          this.autoMonth !== null &&
          this.model().referenceMonth === this.autoMonth &&
          month !== this.autoMonth
        ) {
          this.autoMonth = month;
          this.model.update((model) => ({ ...model, referenceMonth: month }));
        }
      });
    });

    // Edição: carrega o lançamento uma vez.
    effect(() => {
      const id = this.transactionId();
      if (id) untracked(() => void this.load(id));
    });

    // Com um item só, ele acompanha o valor total.
    effect(() => {
      const total = this.model().amountCents;
      untracked(() => {
        const items = this.items();
        if (items.length === 1 && items[0]!.amountCents !== total) {
          this.items.set([{ ...items[0]!, amountCents: total }]);
        }
      });
    });
  }

  protected setType(type: ManualTransactionType): void {
    this.model.update((model) => ({ ...model, type }));
    // Subcategorias de despesa não servem para receita (e vice-versa).
    this.items.update((items) => items.map((item) => ({ ...item, subcategoryId: '' })));
  }

  protected addItem(): void {
    const remainder = this.remainder();
    this.items.update((items) => [
      ...items,
      { ...this.newItem(), amountCents: remainder > 0 ? remainder : null },
    ]);
  }

  protected removeItem(key: number): void {
    this.items.update((items) => items.filter((item) => item.key !== key));
  }

  protected updateItem(key: number, changes: Partial<ItemRow>): void {
    this.items.update((items) =>
      items.map((item) => (item.key === key ? { ...item, ...changes } : item)),
    );
  }

  protected async archive(): Promise<void> {
    const original = this.original();
    if (!original || !(await this.confirm.ask('Excluir este lançamento?', 'Excluir'))) return;
    this.busy.set(true);
    this.serverError.set(null);
    try {
      await this.store.archive(original);
      await this.router.navigateByUrl('/transactions');
    } catch (error) {
      this.handleError(error);
    } finally {
      this.busy.set(false);
    }
  }

  private async load(id: string): Promise<void> {
    try {
      const transaction = await this.store.get(id);
      this.original.set(transaction);
      this.autoMonth = null;
      this.model.set(transactionToForm(transaction));
      this.items.set(
        transaction.items.map((item) => ({
          key: this.nextKey++,
          id: item.id,
          subcategoryId: item.subcategoryId,
          amountCents: item.amountCents,
          notes: item.notes ?? '',
          shares: item.shares.map((share) => ({ ...share })),
        })),
      );
    } catch (error) {
      this.loadError.set(errorMessageOf(error));
    }
  }

  private async save(): Promise<undefined> {
    this.serverError.set(null);
    if (this.itemsMessage()) {
      this.showItemsProblem.set(true);
      return undefined;
    }
    const plainBody = formToBody(this.model(), this.items());
    const formBody = this.cardAccount()
      ? { ...plainBody, billMonth: plainBody.referenceMonth }
      : plainBody;
    const count = this.installments();
    const body =
      this.canInstall() && count > 1 ? { ...formBody, installmentCount: count } : formBody;
    try {
      const original = this.original();
      const saved = original
        ? await this.store.update(original.id, { ...formBody, updatedAt: original.updatedAt })
        : await this.store.create(body);
      const suggestions = await this.billsPaidBy(saved);
      if (suggestions.length > 0) {
        this.paysBills.set(suggestions);
        return undefined;
      }
      await this.router.navigateByUrl('/transactions');
    } catch (error) {
      this.handleError(error);
    }
    return undefined;
  }

  /** Contas da casa abertas que o lançamento salvo pode pagar; falha aqui não atrapalha o salvar. */
  private async billsPaidBy(saved: Transaction): Promise<OccurrenceSuggestion[]> {
    if (saved.type !== TransactionType.EXPENSE && saved.type !== TransactionType.INCOME) return [];
    try {
      return (await this.store.occurrenceSuggestions()).filter(
        (suggestion) => suggestion.transaction.id === saved.id,
      );
    } catch {
      return [];
    }
  }

  /** "Sim": liga o lançamento à conta; "Não": a sugestão não volta (UC-32). */
  protected async answerBill(suggestion: OccurrenceSuggestion, pays: boolean): Promise<void> {
    this.busy.set(true);
    this.serverError.set(null);
    try {
      if (pays) await this.store.acceptOccurrence(suggestion);
      else await this.store.dismissOccurrence(suggestion);
      // Uma conta paga tira as outras sugestões deste lançamento.
      const remaining = pays
        ? []
        : this.paysBills().filter((item) => item.occurrence.id !== suggestion.occurrence.id);
      this.paysBills.set(remaining);
      if (remaining.length === 0) await this.router.navigateByUrl('/transactions');
    } catch (error) {
      this.serverError.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected dueLabel(isoDate: string): string {
    const [year, month, day] = isoDate.split('-');
    return `${day}/${month}/${year}`;
  }

  private handleError(error: unknown): void {
    this.serverError.set(errorMessageOf(error));
    const id = this.transactionId();
    if (id && error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
      void this.load(id); // traz a versão do outro usuário
    }
  }

  private newItem(): ItemRow {
    return { key: this.nextKey++, subcategoryId: '', amountCents: null, notes: '', shares: [] };
  }

  /** Rateio só em despesa e fora da mesada (G23). */
  protected canSplit(item: ItemRow): boolean {
    if (this.model().type !== TransactionType.EXPENSE || !item.subcategoryId) return false;
    const option = this.subcategoryOptions().find(
      (candidate) => candidate.subcategory.id === item.subcategoryId,
    );
    return option !== undefined && !option.subcategory.isPrivate;
  }
}
