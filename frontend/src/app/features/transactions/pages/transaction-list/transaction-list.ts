import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CategoryKind, Money, type Transaction, TransactionType } from '@financeiro/shared';
import {
  LucideArrowLeftRight,
  LucideChevronLeft,
  LucideChevronRight,
  LucideDownload,
  LucidePlus,
  LucideSlidersHorizontal,
  LucideX,
  LucideZap,
} from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { errorMessageOf } from '../../../../core/http/api-error';
import { formatDay, TRANSACTION_TYPE_LABELS } from '../../transaction-labels';
import { TransactionsStore } from '../../state/transactions.store';
import {
  defaultTransactionFilters,
  extraFilterCount,
  filtersFromParams,
  filtersToParams,
  hasFilterParams,
  monthBounds,
  type TransactionFilters,
  type TransactionPeriod,
} from '../../state/transaction-filters';
import { groupAccountsByOwner } from '../../../../ui/account-groups/account-groups';

@Component({
  selector: 'app-transaction-list',
  imports: [
    LucideArrowLeftRight,
    LucideChevronLeft,
    LucideChevronRight,
    LucideDownload,
    LucidePlus,
    LucideSlidersHorizontal,
    LucideX,
    LucideZap,
    MoneyInput,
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
  private amountTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Painel "Mais filtros" aberto. */
  protected readonly moreOpen = signal(false);
  protected readonly extraCount = computed(() => extraFilterCount(this.store.filters()));
  /** Faixa de valor sendo digitada (vai para os filtros quando fica válida). */
  protected readonly amountMin = signal<number | null>(null);
  protected readonly amountMax = signal<number | null>(null);
  protected readonly amountInvalid = computed(() => {
    const min = this.amountMin();
    const max = this.amountMax();
    return min !== null && max !== null && min > max;
  });

  /** Categorias (despesa, depois receita) com as subcategorias, para o filtro. */
  protected readonly categoryGroups = computed(() =>
    [CategoryKind.EXPENSE, CategoryKind.INCOME].flatMap((kind) =>
      this.store
        .categories()
        .filter((category) => category.kind === kind && category.isActive())
        .map((category) => ({
          category,
          subcategories: category.subcategories.filter(
            (subcategory) => subcategory.archivedAt === null,
          ),
        })),
    ),
  );

  protected readonly ownerOptions = computed(() => [
    ...this.store.users().map((user) => ({ id: user.id, name: user.name })),
    { id: 'shared', name: 'Casal' },
  ]);

  /** O período mostrado no cabeçalho quando a lista é por datas. */
  protected readonly datesLabel = computed(() => {
    const { dateFrom, dateTo } = this.store.filters();
    if (dateFrom && dateTo) return `${shortDate(dateFrom)} a ${shortDate(dateTo)}`;
    if (dateFrom) return `Desde ${shortDate(dateFrom)}`;
    if (dateTo) return `Até ${shortDate(dateTo)}`;
    return 'Todas as datas';
  });

  /** Os filtros de "Mais filtros" ativos, como etiquetas que dá para remover. */
  protected readonly chips = computed(() => {
    const filters = this.store.filters();
    const chips: { key: ChipKey; label: string }[] = [];
    if (filters.period === 'dates') chips.push({ key: 'period', label: this.datesLabel() });
    if (filters.owner) {
      const owner = this.ownerOptions().find((option) => option.id === filters.owner);
      chips.push({ key: 'owner', label: `De ${owner?.name ?? 'outra pessoa'}` });
    }
    if (filters.category)
      chips.push({ key: 'category', label: this.categoryLabel(filters.category) });
    if (filters.amountMinCents !== null || filters.amountMaxCents !== null) {
      chips.push({ key: 'amount', label: amountLabel(filters) });
    }
    if (filters.personId) {
      const person = this.store.allPeople().find((candidate) => candidate.id === filters.personId);
      chips.push({ key: 'person', label: `Parte de ${person?.name ?? 'outra pessoa'}` });
    }
    return chips;
  });

  public ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const get = (name: string) => params.get(name);
    if (hasFilterParams(get)) {
      const filters = filtersFromParams(get, defaultTransactionFilters());
      this.syncAmountInputs(filters);
      this.moreOpen.set(extraFilterCount(filters) > 0);
      void this.store.replaceFilters(filters);
    } else {
      this.syncAmountInputs(this.store.filters());
      this.moreOpen.set(this.extraCount() > 0);
      this.syncUrl();
      void this.store.reload();
    }
  }

  /** Baixa o CSV dos lançamentos com os filtros atuais (UC-62). */
  protected async exportCsv(): Promise<void> {
    this.exporting.set(true);
    this.exportError.set(null);
    try {
      const blob = await this.store.exportCsv();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lancamentos-${this.fileSuffix()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      this.exportError.set(errorMessageOf(error));
    } finally {
      this.exporting.set(false);
    }
  }

  protected changeMonth(delta: number): void {
    this.apply({ referenceMonth: this.store.filters().referenceMonth.plusMonths(delta) });
  }

  protected setAccount(accountId: string): void {
    this.apply({ accountId });
  }

  protected setType(type: string): void {
    this.apply({ type: type as TransactionType | '' });
  }

  /** Espera a pessoa parar de digitar antes de buscar. */
  protected setSearch(search: string): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.apply({ search }), 300);
  }

  /** Mês (competência) ou datas: ao trocar para datas, começa com o mês que estava na tela. */
  protected setPeriod(period: TransactionPeriod): void {
    const filters = this.store.filters();
    if (period === filters.period) return;
    if (period === 'dates') {
      const { from, to } = monthBounds(filters.referenceMonth);
      this.apply({ period, dateFrom: from, dateTo: to });
    } else {
      this.apply({ period, dateFrom: '', dateTo: '' });
    }
  }

  /** Uma data passando da outra puxa a outra junto, para o intervalo nunca ficar invertido. */
  protected setDate(which: 'dateFrom' | 'dateTo', value: string): void {
    const { dateFrom, dateTo } = this.store.filters();
    const next = { dateFrom, dateTo, [which]: value };
    if (next.dateFrom && next.dateTo && next.dateFrom > next.dateTo) {
      if (which === 'dateFrom') next.dateTo = next.dateFrom;
      else next.dateFrom = next.dateTo;
    }
    this.apply(next);
  }

  protected setOwner(owner: string): void {
    this.apply({ owner });
  }

  protected setCategory(category: string): void {
    this.apply({ category });
  }

  protected setPerson(personId: string): void {
    this.apply({ personId });
  }

  /** Espera a pessoa parar de digitar; com o mínimo acima do máximo, não filtra. */
  protected setAmount(which: 'min' | 'max', cents: number | null): void {
    (which === 'min' ? this.amountMin : this.amountMax).set(cents);
    clearTimeout(this.amountTimer);
    if (this.amountInvalid()) return;
    this.amountTimer = setTimeout(
      () => this.apply({ amountMinCents: this.amountMin(), amountMaxCents: this.amountMax() }),
      400,
    );
  }

  protected removeChip(key: ChipKey): void {
    switch (key) {
      case 'period':
        this.setPeriod('month');
        return;
      case 'owner':
        this.apply({ owner: '' });
        return;
      case 'category':
        this.apply({ category: '' });
        return;
      case 'amount':
        this.amountMin.set(null);
        this.amountMax.set(null);
        this.apply({ amountMinCents: null, amountMaxCents: null });
        return;
      case 'person':
        this.apply({ personId: '' });
        return;
    }
  }

  /** Volta tudo ao padrão, no mês que estava na tela. */
  protected clearFilters(): void {
    const month =
      this.store.filters().period === 'month'
        ? this.store.filters().referenceMonth
        : defaultTransactionFilters().referenceMonth;
    const filters = { ...defaultTransactionFilters(), referenceMonth: month };
    this.syncAmountInputs(filters);
    void this.store.replaceFilters(filters);
    this.syncUrl();
  }

  protected readonly hasAnyFilter = computed(() => {
    const filters = this.store.filters();
    return (
      this.extraCount() > 0 ||
      filters.accountId !== '' ||
      filters.type !== '' ||
      filters.search.trim() !== ''
    );
  });

  private apply(changes: Partial<TransactionFilters>): void {
    void this.store.setFilters(changes);
    this.syncUrl();
  }

  /** Os filtros no endereço da página, sem criar uma entrada nova no histórico. */
  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: filtersToParams(this.store.filters()),
      replaceUrl: true,
    });
  }

  private syncAmountInputs(filters: TransactionFilters): void {
    this.amountMin.set(filters.amountMinCents);
    this.amountMax.set(filters.amountMaxCents);
  }

  private categoryLabel(value: string): string {
    const [kind, id] = value.split(':');
    if (kind === 'category') {
      const category = this.store.categories().find((candidate) => candidate.id === id);
      return category ? `${category.name} (toda)` : 'Categoria';
    }
    return id ? this.store.subcategoryLabel(id) : 'Categoria';
  }

  private fileSuffix(): string {
    const filters = this.store.filters();
    if (filters.period === 'month') return filters.referenceMonth.toIsoDate().slice(0, 7);
    return `${filters.dateFrom || 'inicio'}-a-${filters.dateTo || 'hoje'}`;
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

type ChipKey = 'period' | 'owner' | 'category' | 'amount' | 'person';

/** `AAAA-MM-DD` → "10/12/2026". */
function shortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

/** "De R$ 100,00 a R$ 500,00", "A partir de R$ 100,00" ou "Até R$ 500,00". */
function amountLabel(filters: TransactionFilters): string {
  const format = (cents: number) => Money.fromCents(cents).format();
  const { amountMinCents: min, amountMaxCents: max } = filters;
  if (min !== null && max !== null) return `De ${format(min)} a ${format(max)}`;
  if (min !== null) return `A partir de ${format(min)}`;
  return `Até ${format(max ?? 0)}`;
}
