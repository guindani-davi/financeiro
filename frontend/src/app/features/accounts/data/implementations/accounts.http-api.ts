import { inject, Injectable } from '@angular/core';
import type {
  Account,
  CardSummary,
  CreateAccountBody,
  CreateInstitutionBody,
  Institution,
  SafeUser,
  UpdateAccountBody,
  UpdateInstitutionBody,
} from '@financeiro/shared';
import { map, type Observable } from 'rxjs';
import { ApiClient } from '../../../../core/http/api-client';
import { AccountsMapper } from '../accounts.mapper';
import { IAccountsApi } from '../i.accounts.api';

@Injectable()
export class AccountsHttpApi extends IAccountsApi {
  private readonly api = inject(ApiClient);

  public listAccounts(): Observable<Account[]> {
    return this.api
      .get<Account[]>('/accounts')
      .pipe(map((accounts) => accounts.map(AccountsMapper.toAccount)));
  }

  public getAccount(id: Account['id']): Observable<Account> {
    return this.api.get<Account>(`/accounts/${id}`).pipe(map(AccountsMapper.toAccount));
  }

  public createAccount(body: CreateAccountBody): Observable<Account> {
    return this.api.post<Account>('/accounts', body).pipe(map(AccountsMapper.toAccount));
  }

  public updateAccount(id: Account['id'], body: UpdateAccountBody): Observable<Account> {
    return this.api.patch<Account>(`/accounts/${id}`, body).pipe(map(AccountsMapper.toAccount));
  }

  public listInstitutions(): Observable<Institution[]> {
    return this.api
      .get<Institution[]>('/institutions')
      .pipe(map((institutions) => institutions.map(AccountsMapper.toInstitution)));
  }

  public createInstitution(body: CreateInstitutionBody): Observable<Institution> {
    return this.api
      .post<Institution>('/institutions', body)
      .pipe(map(AccountsMapper.toInstitution));
  }

  public updateInstitution(
    id: Institution['id'],
    body: UpdateInstitutionBody,
  ): Observable<Institution> {
    return this.api
      .patch<Institution>(`/institutions/${id}`, body)
      .pipe(map(AccountsMapper.toInstitution));
  }

  public getCardSummary(id: Account['id']): Observable<CardSummary> {
    return this.api.get<CardSummary>(`/accounts/${id}/card-summary`);
  }

  public listOwners(): Observable<SafeUser[]> {
    return this.api
      .get<SafeUser[]>('/users')
      .pipe(map((users) => users.map(AccountsMapper.toUser)));
  }
}
