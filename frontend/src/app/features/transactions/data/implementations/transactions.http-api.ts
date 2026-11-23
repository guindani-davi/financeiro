import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  Account,
  Category,
  CreateTransactionBody,
  ListTransactionsQuery,
  PaginatedResponse,
  SafeUser,
  Transaction,
  UpdateTransactionBody,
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

  public archive(id: Transaction['id'], updatedAt: Transaction['updatedAt']): Observable<void> {
    return this.api.delete(`/transactions/${id}?updatedAt=${encodeURIComponent(updatedAt)}`);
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

  public listUsers(): Observable<SafeUser[]> {
    return this.api
      .get<SafeUser[]>('/users')
      .pipe(map((users) => users.map(TransactionsMapper.toUser)));
  }
}
