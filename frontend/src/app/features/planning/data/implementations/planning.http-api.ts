import { inject, Injectable } from '@angular/core';
import { BudgetScope } from '@financeiro/shared';
import type {
  ApplyCreditResponse,
  CreateWriteOffBody,
  PersonReceivableDetail,
  ReceivablesSummary,
  Account,
  AllowanceSummary,
  SaveAllowanceBody,
  BudgetMonth,
  SaveBudgetLineBody,
  SaveBudgetOverrideBody,
  SetBudgetModeBody,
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

  public getBudget(
    referenceMonth: string,
    scope: BudgetScope = BudgetScope.TOTAL,
  ): Observable<BudgetMonth> {
    return this.api.get<BudgetMonth>(`/budget/months/${referenceMonth}?scope=${scope}`);
  }

  public setBudgetMode(referenceMonth: string, body: SetBudgetModeBody): Observable<void> {
    return this.api.putWithoutContent(`/budget/months/${referenceMonth}/mode`, body);
  }

  public saveBudgetLine(body: SaveBudgetLineBody): Observable<void> {
    return this.api.postWithoutContent('/budget/lines', body);
  }

  public saveBudgetOverride(
    referenceMonth: string,
    categoryId: string,
    body: SaveBudgetOverrideBody,
  ): Observable<void> {
    return this.api.putWithoutContent(
      `/budget/months/${referenceMonth}/overrides/${categoryId}`,
      body,
    );
  }

  public deleteBudgetOverride(referenceMonth: string, categoryId: string): Observable<void> {
    return this.api.delete(`/budget/months/${referenceMonth}/overrides/${categoryId}`);
  }

  public getAllowanceSummary(referenceMonth: string): Observable<AllowanceSummary> {
    return this.api.get<AllowanceSummary>(`/allowances/summary?referenceMonth=${referenceMonth}`);
  }

  public saveAllowance(body: SaveAllowanceBody): Observable<void> {
    return this.api.postWithoutContent('/allowances', body);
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

  public getReceivables(): Observable<ReceivablesSummary> {
    return this.api.get<ReceivablesSummary>('/receivables');
  }

  public getPersonReceivable(personId: string): Observable<PersonReceivableDetail> {
    return this.api.get<PersonReceivableDetail>(`/receivables/${personId}`);
  }

  public createWriteOff(body: CreateWriteOffBody): Observable<PersonReceivableDetail> {
    return this.api.post<PersonReceivableDetail>('/receivables/write-offs', body);
  }

  public undoWriteOff(id: string, updatedAt: string): Observable<void> {
    return this.api.delete(
      `/receivables/write-offs/${id}?updatedAt=${encodeURIComponent(updatedAt)}`,
    );
  }

  public applyCredit(personId: string): Observable<ApplyCreditResponse> {
    return this.api.post<ApplyCreditResponse>(`/receivables/${personId}/apply-credit`);
  }
}
