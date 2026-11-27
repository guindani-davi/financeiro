import { inject, Injectable } from '@angular/core';
import type {
  Account,
  Category,
  Commitment,
  CommitmentOccurrence,
  CreateCommitmentBody,
  DismissOccurrenceSuggestionBody,
  OccurrenceSuggestion,
  ReopenOccurrenceBody,
  SafeUser,
  SettleOccurrenceBody,
  SkipOccurrenceBody,
  Transaction,
  UpdateCommitmentBody,
  UpdateOccurrenceBody,
} from '@financeiro/shared';
import { map, type Observable } from 'rxjs';
import { ApiClient } from '../../../../core/http/api-client';
import { AccountsMapper } from '../../../accounts/data/accounts.mapper';
import { CategoriesMapper } from '../../../categories/data/categories.mapper';
import { IPlanningApi } from '../i.planning.api';

@Injectable()
export class PlanningHttpApi extends IPlanningApi {
  private readonly api = inject(ApiClient);

  public listCommitments(): Observable<Commitment[]> {
    return this.api.get<Commitment[]>('/commitments');
  }

  public createCommitment(body: CreateCommitmentBody): Observable<Commitment> {
    return this.api.post<Commitment>('/commitments', body);
  }

  public updateCommitment(id: string, body: UpdateCommitmentBody): Observable<Commitment> {
    return this.api.patch<Commitment>(`/commitments/${id}`, body);
  }

  public listOccurrences(referenceMonth: string): Observable<CommitmentOccurrence[]> {
    return this.api.get<CommitmentOccurrence[]>(
      `/commitment-occurrences?referenceMonth=${referenceMonth}`,
    );
  }

  public updateOccurrence(
    id: string,
    body: UpdateOccurrenceBody,
  ): Observable<CommitmentOccurrence> {
    return this.api.patch<CommitmentOccurrence>(`/commitment-occurrences/${id}`, body);
  }

  public settle(id: string, body: SettleOccurrenceBody): Observable<CommitmentOccurrence> {
    return this.api.post<CommitmentOccurrence>(`/commitment-occurrences/${id}/settle`, body);
  }

  public skip(id: string, body: SkipOccurrenceBody): Observable<CommitmentOccurrence> {
    return this.api.post<CommitmentOccurrence>(`/commitment-occurrences/${id}/skip`, body);
  }

  public reopen(id: string, body: ReopenOccurrenceBody): Observable<CommitmentOccurrence> {
    return this.api.post<CommitmentOccurrence>(`/commitment-occurrences/${id}/reopen`, body);
  }

  public candidates(id: string): Observable<Transaction[]> {
    return this.api.get<Transaction[]>(`/commitment-occurrences/${id}/candidates`);
  }

  public listSuggestions(): Observable<OccurrenceSuggestion[]> {
    return this.api.get<OccurrenceSuggestion[]>('/commitment-occurrences/suggestions');
  }

  public dismissSuggestion(body: DismissOccurrenceSuggestionBody): Observable<void> {
    return this.api.postWithoutContent('/commitment-occurrences/suggestions/dismiss', body);
  }

  public listAccounts(): Observable<Account[]> {
    return this.api
      .get<Account[]>('/accounts')
      .pipe(map((accounts) => accounts.map(AccountsMapper.toAccount)));
  }

  public listCategories(): Observable<Category[]> {
    return this.api
      .get<Category[]>('/categories')
      .pipe(map((categories) => categories.map(CategoriesMapper.toCategory)));
  }

  public listUsers(): Observable<SafeUser[]> {
    return this.api
      .get<SafeUser[]>('/users')
      .pipe(map((users) => users.map(AccountsMapper.toUser)));
  }
}
