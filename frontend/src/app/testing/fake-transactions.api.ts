import {
  type OpenShare,
  type RefundDetail,
  type RefundLink,
  type RefundPurchaseItem,
  type RefundSuggestion,
  type RefundSuggestionBody,
  type SaveRefundLinksBody,
  type Person,
  Account,
  type AcceptMatchBody,
  type DismissOccurrenceSuggestionBody,
  type OccurrenceSuggestion,
  type SettleOccurrenceBody,
  AccountType,
  type ApplyRulesResponse,
  Attachment,
  BankStatus,
  type AttachmentDownload,
  Category,
  CategoryKind,
  type CreateTransactionBody,
  type CreateTransferBody,
  type ListTransactionsQuery,
  type MatchRef,
  type MatchSuggestion,
  type PaginatedResponse,
  type ReviewBatchBody,
  type ReviewBatchResponse,
  type ReviewTransactionBody,
  ReviewStatus,
  SafeUser,
  Subcategory,
  Transaction,
  TransactionItem,
  TransactionSource,
  TransactionType,
  Transfer,
  type UpdateTransactionBody,
  type UpdateTransferBody,
} from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { ITransactionsApi } from '../features/transactions/data/i.transactions.api';

const AT = '2026-11-22T12:00:00.000Z';

export const ME = new SafeUser('user-me', 'Davi', 'davi@example.com');
export const FATHER: Person = {
  id: 'person-father',
  name: 'Pai',
  document: null,
  pixKey: null,
  notes: null,
  archived: false,
  updatedAt: 'v1',
};
export const PARTNER = new SafeUser('user-partner', 'Josy', 'josy@example.com');

export const MY_ACCOUNT = new Account(
  'acc-mine',
  ME.id,
  'inst-itau',
  AccountType.CHECKING,
  'Conta Itaú',
  0,
  '2026-11-01',
  0,
  null,
  AT,
);
export const SHARED_ACCOUNT = new Account(
  'acc-shared',
  null,
  'inst-caixa',
  AccountType.CHECKING,
  'Conta casal',
  0,
  '2026-11-01',
  0,
  null,
  AT,
);
export const PARTNER_ACCOUNT = new Account(
  'acc-partner',
  PARTNER.id,
  'inst-itau',
  AccountType.CHECKING,
  'Conta Josy',
  0,
  '2026-11-01',
  0,
  null,
  AT,
);

const sub = (id: string, categoryId: string, name: string, isPrivate = false) =>
  new Subcategory(id, categoryId, name, isPrivate, false, 1, null, AT);

export const FOOD = new Category('cat-food', CategoryKind.EXPENSE, 'Alimentação', 1, null, AT, [
  sub('sub-market', 'cat-food', 'Mercado'),
  sub('sub-delivery', 'cat-food', 'Delivery'),
]);
export const ALLOWANCE = new Category('cat-allow', CategoryKind.EXPENSE, 'Mesada', 2, null, AT, [
  sub('sub-allowance', 'cat-allow', 'Mesada básica', true),
]);
export const SALARY = new Category('cat-salary', CategoryKind.INCOME, 'Salário', 1, null, AT, [
  sub('sub-salary', 'cat-salary', 'Salário Davi'),
]);

/** Transação importada do banco, ainda não revisada, na conta de ME. */
export function imported(id: string, type: TransactionType, amountCents: number): Transaction {
  return new Transaction(
    id,
    MY_ACCOUNT.id,
    type,
    '2026-11-20',
    '2026-11-01',
    amountCents,
    `BANCO ${id}`,
    `BANCO ${id}`,
    null,
    [],
    `v-${id}`,
    TransactionSource.OPEN_FINANCE,
    BankStatus.POSTED,
    ReviewStatus.PENDING,
  );
}

/** ITransactionsApi em memória: guarda o que foi enviado. */
export class FakeTransactionsApi extends ITransactionsApi {
  public readonly created: CreateTransactionBody[] = [];
  public readonly updated: UpdateTransactionBody[] = [];
  public readonly stored = new Map<string, Transaction>();
  public readonly createdTransfers: CreateTransferBody[] = [];
  public readonly updatedTransfers: UpdateTransferBody[] = [];
  public readonly archivedTransfers: string[] = [];
  public readonly transfers = new Map<string, Transfer>();

  public list(_query: ListTransactionsQuery): Observable<PaginatedResponse<Transaction>> {
    const items = [...this.stored.values()];
    return of({ items, total: items.length, page: 1, limit: 50, totalPages: 1 });
  }

  public get(id: string): Observable<Transaction> {
    return of(this.stored.get(id)!);
  }

  public create(body: CreateTransactionBody): Observable<Transaction> {
    this.created.push(body);
    const transaction = this.toTransaction(`tx-${this.created.length}`, body);
    this.stored.set(transaction.id, transaction);
    return of(transaction);
  }

  public update(id: string, body: UpdateTransactionBody): Observable<Transaction> {
    this.updated.push(body);
    return of(this.toTransaction(id, body));
  }

  public readonly reviewed: { id: string; body: ReviewTransactionBody }[] = [];
  public readonly batches: ReviewBatchBody[] = [];

  public review(id: string, body: ReviewTransactionBody): Observable<Transaction> {
    this.reviewed.push({ id, body });
    return this.get(id);
  }

  public suggestions: MatchSuggestion[] = [];
  public readonly accepted: AcceptMatchBody[] = [];
  public readonly dismissed: MatchRef[] = [];

  public listMatches(): Observable<MatchSuggestion[]> {
    return of([...this.suggestions]);
  }

  public acceptMatch(body: AcceptMatchBody): Observable<void> {
    this.accepted.push(body);
    this.suggestions = this.suggestions.filter((s) => s.first.id !== body.firstId);
    return of(undefined);
  }

  public dismissMatch(ref: MatchRef): Observable<void> {
    this.dismissed.push(ref);
    this.suggestions = this.suggestions.filter((s) => s.first.id !== ref.firstId);
    return of(undefined);
  }

  public occurrenceSuggestions: OccurrenceSuggestion[] = [];
  public readonly settledOccurrences: { occurrenceId: string; body: SettleOccurrenceBody }[] = [];
  public readonly dismissedOccurrences: DismissOccurrenceSuggestionBody[] = [];

  public listOccurrenceSuggestions(): Observable<OccurrenceSuggestion[]> {
    return of([...this.occurrenceSuggestions]);
  }

  public settleOccurrence(occurrenceId: string, body: SettleOccurrenceBody): Observable<void> {
    this.settledOccurrences.push({ occurrenceId, body });
    this.occurrenceSuggestions = this.occurrenceSuggestions.filter(
      (s) => s.occurrence.id !== occurrenceId,
    );
    return of(undefined);
  }

  public dismissOccurrenceSuggestion(body: DismissOccurrenceSuggestionBody): Observable<void> {
    this.dismissedOccurrences.push(body);
    this.occurrenceSuggestions = this.occurrenceSuggestions.filter(
      (s) => s.occurrence.id !== body.occurrenceId || s.transaction.id !== body.transactionId,
    );
    return of(undefined);
  }

  public rulesApplied = 0;

  public applyRules(): Observable<ApplyRulesResponse> {
    this.rulesApplied += 1;
    return of({ classified: 0, reviewed: 0 });
  }

  public reviewBatch(body: ReviewBatchBody): Observable<ReviewBatchResponse> {
    this.batches.push(body);
    return of({ reviewed: body.transactions.length });
  }

  public archive(): Observable<void> {
    return of(undefined);
  }

  public getTransfer(id: string): Observable<Transfer> {
    return of(this.transfers.get(id)!);
  }

  public createTransfer(body: CreateTransferBody): Observable<Transfer> {
    this.createdTransfers.push(body);
    return of(this.toTransfer(`tr-${this.createdTransfers.length}`, body));
  }

  public updateTransfer(id: string, body: UpdateTransferBody): Observable<Transfer> {
    this.updatedTransfers.push(body);
    return of(this.toTransfer(id, body));
  }

  public archiveTransfer(id: string): Observable<void> {
    this.archivedTransfers.push(id);
    return of(undefined);
  }

  public storeTransfer(id: string, body: CreateTransferBody): Transfer {
    const transfer = this.toTransfer(id, body);
    this.transfers.set(id, transfer);
    return transfer;
  }

  public readonly attachments: Attachment[] = [];

  public listAttachments(transactionId: string): Observable<Attachment[]> {
    return of(this.attachments.filter((item) => item.transactionId === transactionId));
  }

  public uploadAttachment(transactionId: string, file: File): Observable<Attachment> {
    const attachment = new Attachment(
      `att-${this.attachments.length + 1}`,
      transactionId,
      file.name,
      'application/pdf',
      file.size,
      AT,
      AT,
    );
    this.attachments.push(attachment);
    return of(attachment);
  }

  public attachmentDownload(): Observable<AttachmentDownload> {
    return of({ url: 'https://storage.example/file', expiresAt: AT });
  }

  public archiveAttachment(): Observable<void> {
    return of(undefined);
  }

  public listAccounts(): Observable<Account[]> {
    return of([MY_ACCOUNT, SHARED_ACCOUNT, PARTNER_ACCOUNT]);
  }

  public listCategories(): Observable<Category[]> {
    return of([FOOD, ALLOWANCE, SALARY]);
  }

  public listUsers(): Observable<SafeUser[]> {
    return of([ME, PARTNER]);
  }

  public people: Person[] = [FATHER];

  public listPeople(): Observable<Person[]> {
    return of(this.people);
  }

  private toTransfer(id: string, body: CreateTransferBody): Transfer {
    return new Transfer(
      id,
      body.fromAccountId,
      body.toAccountId,
      body.amountCents,
      body.transactionDate,
      body.referenceMonth,
      body.description,
      `${id}-out`,
      `${id}-in`,
      AT,
    );
  }

  private toTransaction(id: string, body: CreateTransactionBody): Transaction {
    const sign = body.type === TransactionType.EXPENSE ? -1 : 1;
    return new Transaction(
      id,
      body.accountId,
      body.type,
      body.transactionDate,
      body.referenceMonth,
      sign * body.amountCents,
      body.description,
      body.description,
      null,
      body.items.map(
        (item, index) =>
          new TransactionItem(
            `item-${index}`,
            item.subcategoryId,
            item.amountCents,
            null,
            false,
            item.shares ?? [],
          ),
      ),
      AT,
    );
  }

  public refundLinks = new Map<string, RefundLink[]>();
  public openShares: OpenShare[] = [];
  public purchaseItems: RefundPurchaseItem[] = [];
  public refundSuggestions: RefundSuggestion[] = [];
  public savedRefundLinks: { id: string; body: SaveRefundLinksBody }[] = [];
  public acceptedRefundSuggestions: RefundSuggestionBody[] = [];
  public dismissedRefundSuggestions: RefundSuggestionBody[] = [];

  public getRefund(id: string): Observable<RefundDetail> {
    return of(this.refundDetail(id));
  }

  public saveRefundLinks(id: string, body: SaveRefundLinksBody): Observable<RefundDetail> {
    this.savedRefundLinks.push({ id, body });
    this.refundLinks.set(
      id,
      body.links.map((link, index) => ({ ...link, id: `link-${index}`, label: link.kind })),
    );
    return of(this.refundDetail(id));
  }

  public listOpenShares(personId: string): Observable<OpenShare[]> {
    return of(this.openShares.filter((share) => share.personId === personId));
  }

  public listRefundPurchaseItems(): Observable<RefundPurchaseItem[]> {
    return of([...this.purchaseItems]);
  }

  public listRefundSuggestions(): Observable<RefundSuggestion[]> {
    return of([...this.refundSuggestions]);
  }

  public acceptRefundSuggestion(body: RefundSuggestionBody): Observable<RefundDetail> {
    this.acceptedRefundSuggestions.push(body);
    this.refundSuggestions = this.refundSuggestions.filter(
      (item) => item.refund.id !== body.refundId || item.targetKey !== body.targetKey,
    );
    return of(this.refundDetail(body.refundId));
  }

  public dismissRefundSuggestion(body: RefundSuggestionBody): Observable<void> {
    this.dismissedRefundSuggestions.push(body);
    this.refundSuggestions = this.refundSuggestions.filter(
      (item) => item.refund.id !== body.refundId || item.targetKey !== body.targetKey,
    );
    return of(undefined);
  }

  private refundDetail(id: string): RefundDetail {
    return {
      transaction: this.stored.get(id)!,
      links: this.refundLinks.get(id) ?? [],
      canEdit: true,
    };
  }
}
