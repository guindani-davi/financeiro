import type {
  OpenShare,
  RefundDetail,
  RefundPurchaseItem,
  RefundSuggestion,
  RefundSuggestionBody,
  SaveRefundLinksBody,
  AcceptMatchBody,
  DismissOccurrenceSuggestionBody,
  OccurrenceSuggestion,
  SettleOccurrenceBody,
  Account,
  ApplyRulesResponse,
  Attachment,
  AttachmentDownload,
  Category,
  CreateTransactionBody,
  CreateTransferBody,
  ListTransactionsQuery,
  MatchRef,
  MatchSuggestion,
  PaginatedResponse,
  ReviewBatchBody,
  ReviewBatchResponse,
  ReviewTransactionBody,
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

  public abstract get(id: Transaction['id']): Observable<Transaction>;

  public abstract create(body: CreateTransactionBody): Observable<Transaction>;

  public abstract update(
    id: Transaction['id'],
    body: UpdateTransactionBody,
  ): Observable<Transaction>;

  public abstract review(
    id: Transaction['id'],
    body: ReviewTransactionBody,
  ): Observable<Transaction>;

  public abstract reviewBatch(body: ReviewBatchBody): Observable<ReviewBatchResponse>;

  /** Sugestões de casamento (UC-25). */
  public abstract listMatches(): Observable<MatchSuggestion[]>;

  public abstract acceptMatch(body: AcceptMatchBody): Observable<void>;

  public abstract dismissMatch(ref: MatchRef): Observable<void>;

  /** Contas da casa que um lançamento pode pagar (UC-32). */
  public abstract listOccurrenceSuggestions(): Observable<OccurrenceSuggestion[]>;

  public abstract settleOccurrence(
    occurrenceId: string,
    body: SettleOccurrenceBody,
  ): Observable<void>;

  public abstract dismissOccurrenceSuggestion(
    body: DismissOccurrenceSuggestionBody,
  ): Observable<void>;

  /** Aplica as regras automáticas à caixa de entrada (POST /rules/apply). */
  public abstract applyRules(): Observable<ApplyRulesResponse>;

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

  public abstract listRefundSuggestions(): Observable<RefundSuggestion[]>;

  public abstract acceptRefundSuggestion(body: RefundSuggestionBody): Observable<RefundDetail>;

  public abstract dismissRefundSuggestion(body: RefundSuggestionBody): Observable<void>;
}
