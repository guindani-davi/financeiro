import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AccountType,
  cardBillMonth,
  CategoryKind,
  Money,
  TransactionType,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { LucideChevronLeft } from '@lucide/angular';
import { errorMessageOf } from '../../../../core/http/api-error';
import { SessionStore } from '../../../../core/session/session.store';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { ITransactionsApi } from '../../data/i.transactions.api';
import { TransactionsStore } from '../../state/transactions.store';
import { groupByCategory } from '../../../../ui/category-groups/category-groups';
import { groupAccountsByOwner } from '../../../../ui/account-groups/account-groups';

const LAST_ACCOUNT_KEY = 'financeiro.quick-entry-account';
/** Quantas subcategorias aparecem como botões; as outras ficam na lista. */
const CHIPS = 8;

function todayInSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

function readLastAccount(): string {
  try {
    return localStorage.getItem(LAST_ACCOUNT_KEY) ?? '';
  } catch {
    return '';
  }
}

/**
 * Lançamento rápido de despesa (UC-45), pensado para o celular: a última conta usada (o Caju,
 * de começo), o valor, a subcategoria (as mais usadas na conta primeiro), hoje e uma descrição
 * opcional. Salva e já deixa pronto o próximo.
 */
@Component({
  selector: 'app-quick-entry',
  imports: [LucideChevronLeft, RouterLink, MoneyInput],
  templateUrl: './quick-entry.html',
})
export class QuickEntry {
  private readonly api = inject(ITransactionsApi);
  private readonly session = inject(SessionStore);
  protected readonly store = inject(TransactionsStore);

  protected readonly accountId = signal(readLastAccount());
  protected readonly amountCents = signal<number | null>(null);
  protected readonly subcategoryId = signal('');
  protected readonly date = signal(todayInSaoPaulo());
  protected readonly description = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  /** Quantas vezes cada subcategoria foi usada nos últimos lançamentos da conta. */
  private readonly usage = signal<ReadonlyMap<string, number>>(new Map());

  /** Contas ativas em que quem está logado lança (G1); as de benefício primeiro. */
  protected readonly accounts = computed(() => {
    const me = this.session.currentUser()?.id;
    return this.store
      .accounts()
      .filter(
        (account) =>
          account.isActive() &&
          (account.ownerId === null || account.ownerId === me) &&
          account.type !== AccountType.INVESTMENT,
      )
      .sort(
        (a, b) =>
          Number(b.type === AccountType.BENEFIT) - Number(a.type === AccountType.BENEFIT) ||
          a.nickname.localeCompare(b.nickname, 'pt-BR'),
      );
  });

  /** Por dono, mantendo as de benefício primeiro. */
  protected readonly accountGroups = computed(() =>
    groupAccountsByOwner(this.accounts(), this.store.users(), { keepOrder: true }),
  );

  protected readonly account = computed(() =>
    this.accounts().find((account) => account.id === this.accountId()),
  );

  /** Subcategorias de despesa, as mais usadas na conta primeiro. */
  protected readonly options = computed(() => {
    const account = this.account();
    const usage = this.usage();
    return this.store
      .subcategoryOptions(CategoryKind.EXPENSE, account ? !account.isShared() : true)
      .map((option, index) => ({ option, index, count: usage.get(option.subcategory.id) ?? 0 }))
      .sort((a, b) => b.count - a.count || a.index - b.index)
      .map(({ option }) => option);
  });
  protected readonly chips = computed(() => this.options().slice(0, CHIPS));
  protected readonly optionGroups = computed(() => groupByCategory(this.options()));
  protected readonly selectedLabel = computed(() => {
    const option = this.options().find((item) => item.subcategory.id === this.subcategoryId());
    return option ? option.subcategory.name : '';
  });

  protected readonly problem = computed(() => {
    if (!this.account()) return 'Escolha a conta';
    if (!this.amountCents() || this.amountCents()! <= 0) return 'Informe o valor';
    if (!this.subcategoryId()) return 'Escolha a subcategoria';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(this.date())) return 'Informe a data';
    return null;
  });

  public constructor() {
    // Sem conta lembrada (ou ela sumiu): a primeira de benefício, senão a primeira.
    effect(() => {
      const accounts = this.accounts();
      untracked(() => {
        if (accounts.length > 0 && !accounts.some((item) => item.id === this.accountId())) {
          this.accountId.set(accounts[0]!.id);
        }
      });
    });
    effect(() => {
      const id = this.accountId();
      if (id) untracked(() => void this.loadUsage(id));
    });
  }

  protected selectAccount(id: string): void {
    this.accountId.set(id);
    this.subcategoryId.set('');
    try {
      localStorage.setItem(LAST_ACCOUNT_KEY, id);
    } catch {
      // Sem armazenamento: vale só nesta visita.
    }
  }

  protected async save(): Promise<void> {
    const account = this.account();
    const amount = this.amountCents();
    if (this.problem() || !account || !amount) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    const label = this.selectedLabel();
    try {
      await this.store.create({
        accountId: account.id,
        type: TransactionType.EXPENSE,
        transactionDate: this.date(),
        referenceMonth:
          account.closingDay !== null && account.dueDay !== null
            ? cardBillMonth(this.date(), account.closingDay, account.dueDay)
            : `${this.date().slice(0, 7)}-01`,
        // No cartão, a fatura da data; a competência sai dela no servidor (UC-18).
        ...(account.closingDay !== null &&
          account.dueDay !== null && {
            billMonth: cardBillMonth(this.date(), account.closingDay, account.dueDay),
          }),
        amountCents: amount,
        description: this.description().trim() || label,
        items: [{ subcategoryId: this.subcategoryId(), amountCents: amount }],
      });
      try {
        localStorage.setItem(LAST_ACCOUNT_KEY, account.id);
      } catch {
        // Sem armazenamento: vale só nesta visita.
      }
      this.notice.set(`Salvo: ${Money.fromCents(amount).format()} em ${label}`);
      // Pronto para o próximo: mesma conta e data; valor, subcategoria e descrição limpos.
      this.amountCents.set(null);
      this.subcategoryId.set('');
      this.description.set('');
      void this.loadUsage(account.id);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }

  private async loadUsage(accountId: string): Promise<void> {
    try {
      const page = await firstValueFrom(
        this.api.list({ accountId, type: TransactionType.EXPENSE, page: 1, limit: 100 }),
      );
      const usage = new Map<string, number>();
      for (const transaction of page.items) {
        for (const item of transaction.items) {
          usage.set(item.subcategoryId, (usage.get(item.subcategoryId) ?? 0) + 1);
        }
      }
      if (this.accountId() === accountId) this.usage.set(usage);
    } catch {
      // Sem o histórico, a ordem é a das categorias.
    }
  }
}
