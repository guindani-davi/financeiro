import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  type OpenShare,
  type RefundDetail,
  type RefundLinkBody,
  type RefundPurchaseItem,
  type Account,
  type Attachment,
  type AttachmentDownload,
  type CategoryKind,
  type CreateTransactionBody,
  type CreateTransferBody,
  type ListTransactionsQuery,
  type OccurrenceSuggestion,
  type Subcategory,
  type Transaction,
  type Transfer,
  type UpdateTransactionBody,
  type UpdateTransferBody,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { ITransactionsApi } from '../data/i.transactions.api';
import {
  defaultTransactionFilters,
  type TransactionFilters,
  toListQuery,
} from './transaction-filters';

export type { TransactionFilters } from './transaction-filters';

const PAGE_SIZE = 50;

export interface SubcategoryOption {
  readonly subcategory: Subcategory;
  readonly categoryName: string;
}

/** Lista de lançamentos (com filtros e "carregar mais") e os dados de apoio do formulário. */
@Injectable()
export class TransactionsStore {
  private readonly api = inject(ITransactionsApi);

  private readonly accountsResource = rxResource({ stream: () => this.api.listAccounts() });
  private readonly categoriesResource = rxResource({ stream: () => this.api.listCategories() });
  private readonly usersResource = rxResource({ stream: () => this.api.listUsers() });
  private readonly peopleResource = rxResource({ stream: () => this.api.listPeople() });

  public readonly accounts = computed(() => this.accountsResource.value() ?? []);
  public readonly categories = computed(() => this.categoriesResource.value() ?? []);
  public readonly users = computed(() => this.usersResource.value() ?? []);
  /** Pessoas ativas, para o rateio. */
  public readonly people = computed(() =>
    (this.peopleResource.value() ?? []).filter((person) => !person.archived),
  );

  private readonly filterState = signal<TransactionFilters>(defaultTransactionFilters());
  private readonly loaded = signal<Transaction[]>([]);
  private readonly totalCount = signal(0);
  private readonly sumOfResult = signal(0);
  private readonly loading = signal(false);
  private readonly failure = signal<unknown>(null);
  private request = 0;

  public readonly filters = this.filterState.asReadonly();
  public readonly transactions = this.loaded.asReadonly();
  public readonly total = this.totalCount.asReadonly();
  /** Soma (com sinal) de tudo o que o filtro encontrou, não só do que já carregou. */
  public readonly sumCents = this.sumOfResult.asReadonly();
  /** Todas as pessoas, inclusive arquivadas, para filtrar quem tem parte. */
  public readonly allPeople = computed(() => this.peopleResource.value() ?? []);
  public readonly isLoading = this.loading.asReadonly();
  public readonly error = this.failure.asReadonly();
  public readonly hasMore = computed(() => this.loaded().length < this.totalCount());

  /** Lançamentos agrupados por data, na ordem da lista. */
  public readonly byDate = computed(() => {
    const groups: { date: string; transactions: Transaction[] }[] = [];
    for (const transaction of this.loaded()) {
      const last = groups.at(-1);
      if (last?.date === transaction.transactionDate) {
        last.transactions.push(transaction);
      } else {
        groups.push({ date: transaction.transactionDate, transactions: [transaction] });
      }
    }
    return groups;
  });

  public setFilters(changes: Partial<TransactionFilters>): Promise<void> {
    this.filterState.update((current) => ({ ...current, ...changes }));
    return this.reload();
  }

  /** Troca todos os filtros (ex.: os que vieram no endereço da página). */
  public replaceFilters(filters: TransactionFilters): Promise<void> {
    this.filterState.set(filters);
    return this.reload();
  }

  /**
   * Busca de novo os dados de apoio (contas, categorias, usuários, pessoas), que outras telas
   * podem ter mudado. A lista de lançamentos recarrega na própria página.
   */
  public refresh(): void {
    this.accountsResource.reload();
    this.categoriesResource.reload();
    this.usersResource.reload();
    this.peopleResource.reload();
  }

  /** Recarrega a primeira página com os filtros atuais. */
  public async reload(): Promise<void> {
    await this.fetch(1, false);
  }

  public async loadMore(): Promise<void> {
    await this.fetch(Math.floor(this.loaded().length / PAGE_SIZE) + 1, true);
  }

  public get(id: Transaction['id']): Promise<Transaction> {
    return firstValueFrom(this.api.get(id));
  }

  public create(body: CreateTransactionBody): Promise<Transaction> {
    return firstValueFrom(this.api.create(body));
  }

  public update(id: Transaction['id'], body: UpdateTransactionBody): Promise<Transaction> {
    return firstValueFrom(this.api.update(id, body));
  }

  public occurrenceSuggestions(): Promise<OccurrenceSuggestion[]> {
    return firstValueFrom(this.api.listOccurrenceSuggestions());
  }

  /** Aceitar = ligar o lançamento à conta da casa. */
  public acceptOccurrence(suggestion: OccurrenceSuggestion): Promise<void> {
    return firstValueFrom(
      this.api.settleOccurrence(suggestion.occurrence.id, {
        transactionId: suggestion.transaction.id,
        updatedAt: suggestion.occurrence.updatedAt,
      }),
    );
  }

  public dismissOccurrence(suggestion: OccurrenceSuggestion): Promise<void> {
    return firstValueFrom(
      this.api.dismissOccurrenceSuggestion({
        occurrenceId: suggestion.occurrence.id,
        transactionId: suggestion.transaction.id,
      }),
    );
  }

  public refund(id: Transaction['id']): Promise<RefundDetail> {
    return firstValueFrom(this.api.getRefund(id));
  }

  public saveRefundLinks(
    refund: Transaction,
    links: readonly RefundLinkBody[],
  ): Promise<RefundDetail> {
    return firstValueFrom(
      this.api.saveRefundLinks(refund.id, { links: [...links], updatedAt: refund.updatedAt }),
    );
  }

  public openShares(personId: string): Promise<OpenShare[]> {
    return firstValueFrom(this.api.listOpenShares(personId));
  }

  public refundPurchaseItems(id: Transaction['id']): Promise<RefundPurchaseItem[]> {
    return firstValueFrom(this.api.listRefundPurchaseItems(id));
  }

  public archive(transaction: Transaction): Promise<void> {
    return firstValueFrom(this.api.archive(transaction.id, transaction.updatedAt));
  }

  public getTransfer(id: Transfer['id']): Promise<Transfer> {
    return firstValueFrom(this.api.getTransfer(id));
  }

  public createTransfer(body: CreateTransferBody): Promise<Transfer> {
    return firstValueFrom(this.api.createTransfer(body));
  }

  public updateTransfer(id: Transfer['id'], body: UpdateTransferBody): Promise<Transfer> {
    return firstValueFrom(this.api.updateTransfer(id, body));
  }

  public archiveTransfer(transfer: Transfer): Promise<void> {
    return firstValueFrom(this.api.archiveTransfer(transfer.id, transfer.updatedAt));
  }

  public listAttachments(transactionId: Transaction['id']): Promise<Attachment[]> {
    return firstValueFrom(this.api.listAttachments(transactionId));
  }

  public uploadAttachment(transactionId: Transaction['id'], file: File): Promise<Attachment> {
    return firstValueFrom(this.api.uploadAttachment(transactionId, file));
  }

  public attachmentDownload(attachment: Attachment): Promise<AttachmentDownload> {
    return firstValueFrom(this.api.attachmentDownload(attachment.id));
  }

  public archiveAttachment(attachment: Attachment): Promise<void> {
    return firstValueFrom(this.api.archiveAttachment(attachment.id, attachment.updatedAt));
  }

  /** "Conta Itaú · Davi". */
  public accountLabel(id: Account['id']): string {
    const account = this.account(id);
    if (!account) return '';
    const owner = this.ownerName(account);
    return owner ? `${account.nickname} · ${owner}` : account.nickname;
  }

  public account(id: Account['id']): Account | undefined {
    return this.accounts().find((account) => account.id === id);
  }

  public ownerName(account: Account | undefined): string {
    if (!account) return '';
    if (account.ownerId === null) return 'Casal';
    return this.users().find((user) => user.id === account.ownerId)?.name ?? '';
  }

  /** "Alimentação › Mercado". */
  public subcategoryLabel(id: Subcategory['id']): string {
    for (const category of this.categories()) {
      const subcategory = category.subcategories.find((candidate) => candidate.id === id);
      if (subcategory) return `${category.name} › ${subcategory.name}`;
    }
    return 'Subcategoria';
  }

  /**
   * Opções de subcategoria para um item: ativas, do tipo certo e, em conta do casal, sem as
   * privadas. `keepId` mantém a atual na edição, mesmo que arquivada.
   */
  public subcategoryOptions(
    kind: CategoryKind,
    allowPrivate: boolean,
    keepIds: readonly string[] = [],
  ): SubcategoryOption[] {
    return this.categories()
      .filter((category) => category.kind === kind)
      .flatMap((category) =>
        category.subcategories
          .filter(
            (subcategory) =>
              keepIds.includes(subcategory.id) ||
              (category.isActive() &&
                subcategory.archivedAt === null &&
                (allowPrivate || !subcategory.isPrivate)),
          )
          .map((subcategory) => ({ subcategory, categoryName: category.name })),
      );
  }

  /** CSV dos lançamentos com os filtros atuais (UC-62). */
  public exportCsv(): Promise<Blob> {
    return firstValueFrom(this.api.exportCsv(this.filterQuery()));
  }

  private filterQuery(): ListTransactionsQuery {
    return toListQuery(this.filterState());
  }

  private async fetch(page: number, append: boolean): Promise<void> {
    const request = ++this.request;
    this.loading.set(true);
    this.failure.set(null);
    try {
      const result = await firstValueFrom(
        this.api.list({ ...this.filterQuery(), page, limit: PAGE_SIZE }),
      );
      if (request !== this.request) return; // resposta de um filtro antigo
      this.loaded.set(append ? [...this.loaded(), ...result.items] : result.items);
      this.totalCount.set(result.total);
      this.sumOfResult.set(result.sumCents);
    } catch (error) {
      if (request === this.request) this.failure.set(error);
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }
}
