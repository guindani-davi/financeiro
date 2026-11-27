import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  type OpenShare,
  type RefundDetail,
  type RefundLinkBody,
  type RefundPurchaseItem,
  type RefundSuggestion,
  type AcceptMatchBody,
  type Account,
  type ApplyRulesResponse,
  type Attachment,
  type AttachmentDownload,
  type CategoryKind,
  type CreateTransactionBody,
  type CreateTransferBody,
  type MatchRef,
  type MatchSuggestion,
  type OccurrenceSuggestion,
  type PaginatedResponse,
  ReferenceMonth,
  type ReviewBatchBody,
  type ReviewBatchResponse,
  ReviewStatus,
  type ReviewTransactionBody,
  type Subcategory,
  type Transaction,
  type TransactionType,
  type Transfer,
  type UpdateTransactionBody,
  type UpdateTransferBody,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { ITransactionsApi } from '../data/i.transactions.api';

const PAGE_SIZE = 50;
/** A caixa de entrada mostra até o limite da API; o resto aparece depois de revisar estas. */
const INBOX_PAGE_SIZE = 100;

export interface TransactionFilters {
  readonly referenceMonth: ReferenceMonth;
  readonly accountId: string;
  readonly type: TransactionType | '';
  readonly search: string;
}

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

  private readonly filterState = signal<TransactionFilters>({
    referenceMonth: ReferenceMonth.fromInstant(new Date()),
    accountId: '',
    type: '',
    search: '',
  });
  private readonly loaded = signal<Transaction[]>([]);
  private readonly totalCount = signal(0);
  private readonly loading = signal(false);
  private readonly failure = signal<unknown>(null);
  private request = 0;

  public readonly filters = this.filterState.asReadonly();
  public readonly transactions = this.loaded.asReadonly();
  public readonly total = this.totalCount.asReadonly();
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

  public review(id: Transaction['id'], body: ReviewTransactionBody): Promise<Transaction> {
    return firstValueFrom(this.api.review(id, body));
  }

  public matches(): Promise<MatchSuggestion[]> {
    return firstValueFrom(this.api.listMatches());
  }

  public acceptMatch(suggestion: MatchSuggestion): Promise<void> {
    const body: AcceptMatchBody = {
      kind: suggestion.kind,
      firstId: suggestion.first.id,
      secondId: suggestion.second.id,
      firstUpdatedAt: suggestion.first.updatedAt,
      secondUpdatedAt: suggestion.second.updatedAt,
    };
    return firstValueFrom(this.api.acceptMatch(body));
  }

  public dismissMatch(suggestion: MatchSuggestion): Promise<void> {
    const ref: MatchRef = {
      kind: suggestion.kind,
      firstId: suggestion.first.id,
      secondId: suggestion.second.id,
    };
    return firstValueFrom(this.api.dismissMatch(ref));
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

  public refundSuggestions(): Promise<RefundSuggestion[]> {
    return firstValueFrom(this.api.listRefundSuggestions());
  }

  public acceptRefundSuggestion(suggestion: RefundSuggestion): Promise<RefundDetail> {
    return firstValueFrom(
      this.api.acceptRefundSuggestion({
        refundId: suggestion.refund.id,
        targetKey: suggestion.targetKey,
        updatedAt: suggestion.refund.updatedAt,
      }),
    );
  }

  public dismissRefundSuggestion(suggestion: RefundSuggestion): Promise<void> {
    return firstValueFrom(
      this.api.dismissRefundSuggestion({
        refundId: suggestion.refund.id,
        targetKey: suggestion.targetKey,
      }),
    );
  }

  public applyRules(): Promise<ApplyRulesResponse> {
    return firstValueFrom(this.api.applyRules());
  }

  public reviewBatch(body: ReviewBatchBody): Promise<ReviewBatchResponse> {
    return firstValueFrom(this.api.reviewBatch(body));
  }

  /**
   * Caixa de entrada: importadas ainda não revisadas das contas de quem vê (as dos outros nem
   * chegam, G13), de todos os meses, mais recentes primeiro.
   */
  public async inbox(): Promise<PaginatedResponse<Transaction>> {
    return firstValueFrom(
      this.api.list({ reviewStatus: ReviewStatus.PENDING, page: 1, limit: INBOX_PAGE_SIZE }),
    );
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

  private async fetch(page: number, append: boolean): Promise<void> {
    const request = ++this.request;
    const filters = this.filterState();
    this.loading.set(true);
    this.failure.set(null);
    try {
      const result = await firstValueFrom(
        this.api.list({
          referenceMonth: filters.referenceMonth.toIsoDate(),
          ...(filters.accountId && { accountId: filters.accountId }),
          ...(filters.type && { type: filters.type }),
          ...(filters.search.trim() && { search: filters.search.trim() }),
          page,
          limit: PAGE_SIZE,
        }),
      );
      if (request !== this.request) return; // resposta de um filtro antigo
      this.loaded.set(append ? [...this.loaded(), ...result.items] : result.items);
      this.totalCount.set(result.total);
    } catch (error) {
      if (request === this.request) this.failure.set(error);
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }
}
