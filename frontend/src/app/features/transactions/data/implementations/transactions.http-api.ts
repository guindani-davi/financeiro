import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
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
import { map, type Observable } from 'rxjs';
import { ApiClient } from '../../../../core/http/api-client';
import { ITransactionsApi } from '../i.transactions.api';
import { TransactionsMapper } from '../transactions.mapper';

@Injectable()
export class TransactionsHttpApi extends ITransactionsApi {
  private readonly api = inject(ApiClient);

  public list(query: ListTransactionsQuery): Observable<PaginatedResponse<Transaction>> {
    return this.api
      .get<PaginatedResponse<Transaction>>(`/transactions?${toParams(query).toString()}`)
      .pipe(map(TransactionsMapper.toPage));
  }

  public exportCsv(query: ListTransactionsQuery): Observable<Blob> {
    return this.api.getBlob(`/transactions/export?${toParams(query).toString()}`);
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
}

function toRefundDetail(detail: RefundDetail): RefundDetail {
  return { ...detail, transaction: TransactionsMapper.toTransaction(detail.transaction) };
}

/** Filtros da lista como query string (sem os vazios). */
function toParams(query: ListTransactionsQuery): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params = params.set(key, String(value));
    }
  }
  return params;
}
