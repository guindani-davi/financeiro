import type {
  OpenShare,
  RefundDetail,
  RefundPurchaseItem,
  SaveRefundLinksBody,
  DismissOccurrenceSuggestionBody,
  OccurrenceSuggestion,
  SettleOccurrenceBody,
  Account,
  Attachment,
  AttachmentDownload,
  Category,
  CreateTransactionBody,
  CreateTransferBody,
  ListTransactionsQuery,
  PaginatedResponse,
  Person,
  SafeUser,
  Transaction,
  Transfer,
  UpdateTransactionBody,
  UpdateTransferBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';

/** Rotas usadas pela feature de lançamentos: /transactions e os dados de apoio. */
export abstract class ITransactionsApi {
  public abstract list(query: ListTransactionsQuery): Observable<PaginatedResponse<Transaction>>;

  /** CSV de todos os lançamentos com esses filtros (UC-62), sem paginação. */
  public abstract exportCsv(query: ListTransactionsQuery): Observable<Blob>;

  public abstract get(id: Transaction['id']): Observable<Transaction>;

  public abstract create(body: CreateTransactionBody): Observable<Transaction>;

  public abstract update(
    id: Transaction['id'],
    body: UpdateTransactionBody,
  ): Observable<Transaction>;

  /** Contas da casa que um lançamento pode pagar (UC-32). */
  public abstract listOccurrenceSuggestions(): Observable<OccurrenceSuggestion[]>;

  public abstract settleOccurrence(
    occurrenceId: string,
    body: SettleOccurrenceBody,
  ): Observable<void>;

  public abstract dismissOccurrenceSuggestion(
    body: DismissOccurrenceSuggestionBody,
  ): Observable<void>;

  public abstract archive(
    id: Transaction['id'],
    updatedAt: Transaction['updatedAt'],
  ): Observable<void>;

  public abstract getTransfer(id: Transfer['id']): Observable<Transfer>;

  public abstract createTransfer(body: CreateTransferBody): Observable<Transfer>;

  public abstract updateTransfer(
    id: Transfer['id'],
    body: UpdateTransferBody,
  ): Observable<Transfer>;

  public abstract archiveTransfer(
    id: Transfer['id'],
    updatedAt: Transfer['updatedAt'],
  ): Observable<void>;

  public abstract listAttachments(transactionId: Transaction['id']): Observable<Attachment[]>;

  public abstract uploadAttachment(
    transactionId: Transaction['id'],
    file: File,
  ): Observable<Attachment>;

  public abstract attachmentDownload(id: Attachment['id']): Observable<AttachmentDownload>;

  public abstract archiveAttachment(
    id: Attachment['id'],
    updatedAt: Attachment['updatedAt'],
  ): Observable<void>;

  public abstract listAccounts(): Observable<Account[]>;

  public abstract listCategories(): Observable<Category[]>;

  public abstract listUsers(): Observable<SafeUser[]>;

  /** Pessoas para o rateio (UC-41). */
  public abstract listPeople(): Observable<Person[]>;

  /** Reembolso e os vínculos dele (UC-42). */
  public abstract getRefund(id: Transaction['id']): Observable<RefundDetail>;

  public abstract saveRefundLinks(
    id: Transaction['id'],
    body: SaveRefundLinksBody,
  ): Observable<RefundDetail>;

  /** Partes em aberto de uma pessoa, das mais antigas para as mais novas. */
  public abstract listOpenShares(personId: string): Observable<OpenShare[]>;

  /** Itens de compra que um estorno pode abater. */
  public abstract listRefundPurchaseItems(id: Transaction['id']): Observable<RefundPurchaseItem[]>;
}
