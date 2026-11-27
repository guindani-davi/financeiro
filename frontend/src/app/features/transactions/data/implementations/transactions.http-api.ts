import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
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
import { map, type Observable } from 'rxjs';
import { ApiClient } from '../../../../core/http/api-client';
import { ITransactionsApi } from '../i.transactions.api';
import { TransactionsMapper } from '../transactions.mapper';

@Injectable()
export class TransactionsHttpApi extends ITransactionsApi {
  private readonly api = inject(ApiClient);

  public list(query: ListTransactionsQuery): Observable<PaginatedResponse<Transaction>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.api
      .get<PaginatedResponse<Transaction>>(`/transactions?${params.toString()}`)
      .pipe(map(TransactionsMapper.toPage));
  }

  public get(id: Transaction['id']): Observable<Transaction> {
    return this.api
      .get<Transaction>(`/transactions/${id}`)
      .pipe(map(TransactionsMapper.toTransaction));
  }

  public create(body: CreateTransactionBody): Observable<Transaction> {
    return this.api
      .post<Transaction>('/transactions', body)
      .pipe(map(TransactionsMapper.toTransaction));
  }

  public update(id: Transaction['id'], body: UpdateTransactionBody): Observable<Transaction> {
    return this.api
      .put<Transaction>(`/transactions/${id}`, body)
      .pipe(map(TransactionsMapper.toTransaction));
  }

  public review(id: Transaction['id'], body: ReviewTransactionBody): Observable<Transaction> {
    return this.api
      .post<Transaction>(`/transactions/${id}/review`, body)
      .pipe(map(TransactionsMapper.toTransaction));
  }

  public listMatches(): Observable<MatchSuggestion[]> {
    return this.api.get<MatchSuggestion[]>('/matches').pipe(
      map((suggestions) =>
        suggestions.map((suggestion) => ({
          ...suggestion,
          first: TransactionsMapper.toTransaction(suggestion.first),
          second: TransactionsMapper.toTransaction(suggestion.second),
        })),
      ),
    );
  }

  public acceptMatch(body: AcceptMatchBody): Observable<void> {
    return this.api.postWithoutContent('/matches/accept', body);
  }

  public dismissMatch(ref: MatchRef): Observable<void> {
    return this.api.postWithoutContent('/matches/dismiss', ref);
  }

  public listOccurrenceSuggestions(): Observable<OccurrenceSuggestion[]> {
    return this.api.get<OccurrenceSuggestion[]>('/commitment-occurrences/suggestions').pipe(
      map((suggestions) =>
        suggestions.map((suggestion) => ({
          ...suggestion,
          transaction: TransactionsMapper.toTransaction(suggestion.transaction),
        })),
      ),
    );
  }

  public settleOccurrence(occurrenceId: string, body: SettleOccurrenceBody): Observable<void> {
    return this.api.postWithoutContent(`/commitment-occurrences/${occurrenceId}/settle`, body);
  }

  public dismissOccurrenceSuggestion(body: DismissOccurrenceSuggestionBody): Observable<void> {
    return this.api.postWithoutContent('/commitment-occurrences/suggestions/dismiss', body);
  }

  public applyRules(): Observable<ApplyRulesResponse> {
    return this.api.post<ApplyRulesResponse>('/rules/apply');
  }

  public reviewBatch(body: ReviewBatchBody): Observable<ReviewBatchResponse> {
    return this.api.post<ReviewBatchResponse>('/transactions/review-batch', body);
  }

  public archive(id: Transaction['id'], updatedAt: Transaction['updatedAt']): Observable<void> {
    return this.api.delete(`/transactions/${id}?updatedAt=${encodeURIComponent(updatedAt)}`);
  }

  public getTransfer(id: Transfer['id']): Observable<Transfer> {
    return this.api.get<Transfer>(`/transfers/${id}`).pipe(map(TransactionsMapper.toTransfer));
  }

  public createTransfer(body: CreateTransferBody): Observable<Transfer> {
    return this.api.post<Transfer>('/transfers', body).pipe(map(TransactionsMapper.toTransfer));
  }

  public updateTransfer(id: Transfer['id'], body: UpdateTransferBody): Observable<Transfer> {
    return this.api
      .put<Transfer>(`/transfers/${id}`, body)
      .pipe(map(TransactionsMapper.toTransfer));
  }

  public archiveTransfer(id: Transfer['id'], updatedAt: Transfer['updatedAt']): Observable<void> {
    return this.api.delete(`/transfers/${id}?updatedAt=${encodeURIComponent(updatedAt)}`);
  }

  public listAttachments(transactionId: Transaction['id']): Observable<Attachment[]> {
    return this.api
      .get<Attachment[]>(`/transactions/${transactionId}/attachments`)
      .pipe(map((attachments) => attachments.map(TransactionsMapper.toAttachment)));
  }

  public uploadAttachment(transactionId: Transaction['id'], file: File): Observable<Attachment> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.api
      .post<Attachment>(`/transactions/${transactionId}/attachments`, body)
      .pipe(map(TransactionsMapper.toAttachment));
  }

  public attachmentDownload(id: Attachment['id']): Observable<AttachmentDownload> {
    return this.api.get<AttachmentDownload>(`/attachments/${id}/download-url`);
  }

  public archiveAttachment(
    id: Attachment['id'],
    updatedAt: Attachment['updatedAt'],
  ): Observable<void> {
    return this.api.delete(`/attachments/${id}?updatedAt=${encodeURIComponent(updatedAt)}`);
  }

  public listAccounts(): Observable<Account[]> {
    return this.api
      .get<Account[]>('/accounts')
      .pipe(map((accounts) => accounts.map(TransactionsMapper.toAccount)));
  }

  public listCategories(): Observable<Category[]> {
    return this.api
      .get<Category[]>('/categories')
      .pipe(map((categories) => categories.map(TransactionsMapper.toCategory)));
  }

  public listPeople(): Observable<Person[]> {
    return this.api.get<Person[]>('/people');
  }

  public listUsers(): Observable<SafeUser[]> {
    return this.api
      .get<SafeUser[]>('/users')
      .pipe(map((users) => users.map(TransactionsMapper.toUser)));
  }

  public getRefund(id: Transaction['id']): Observable<RefundDetail> {
    return this.api.get<RefundDetail>(`/refunds/${id}`).pipe(map(toRefundDetail));
  }

  public saveRefundLinks(
    id: Transaction['id'],
    body: SaveRefundLinksBody,
  ): Observable<RefundDetail> {
    return this.api.put<RefundDetail>(`/refunds/${id}/links`, body).pipe(map(toRefundDetail));
  }

  public listOpenShares(personId: string): Observable<OpenShare[]> {
    return this.api.get<OpenShare[]>(
      `/refunds/open-shares?personId=${encodeURIComponent(personId)}`,
    );
  }

  public listRefundPurchaseItems(id: Transaction['id']): Observable<RefundPurchaseItem[]> {
    return this.api.get<RefundPurchaseItem[]>(`/refunds/${id}/purchase-items`);
  }

  public listRefundSuggestions(): Observable<RefundSuggestion[]> {
    return this.api.get<RefundSuggestion[]>('/refunds/suggestions').pipe(
      map((suggestions) =>
        suggestions.map((suggestion) => ({
          ...suggestion,
          refund: TransactionsMapper.toTransaction(suggestion.refund),
        })),
      ),
    );
  }

  public acceptRefundSuggestion(body: RefundSuggestionBody): Observable<RefundDetail> {
    return this.api
      .post<RefundDetail>('/refunds/suggestions/accept', body)
      .pipe(map(toRefundDetail));
  }

  public dismissRefundSuggestion(body: RefundSuggestionBody): Observable<void> {
    return this.api.postWithoutContent('/refunds/suggestions/dismiss', body);
  }
}

function toRefundDetail(detail: RefundDetail): RefundDetail {
  return { ...detail, transaction: TransactionsMapper.toTransaction(detail.transaction) };
}
