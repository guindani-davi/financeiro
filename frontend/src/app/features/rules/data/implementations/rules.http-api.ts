import { inject, Injectable } from '@angular/core';
import type {
  Account,
  ApplyRulesResponse,
  Category,
  Commitment,
  CreateRuleBody,
  Rule,
  UpdateRuleBody,
} from '@financeiro/shared';
import { map, type Observable } from 'rxjs';
import { ApiClient } from '../../../../core/http/api-client';
import { AccountsMapper } from '../../../accounts/data/accounts.mapper';
import { CategoriesMapper } from '../../../categories/data/categories.mapper';
import { IRulesApi } from '../i.rules.api';

@Injectable()
export class RulesHttpApi extends IRulesApi {
  private readonly api = inject(ApiClient);

  public list(): Observable<Rule[]> {
    return this.api.get<Rule[]>('/rules');
  }

  public create(body: CreateRuleBody): Observable<Rule> {
    return this.api.post<Rule>('/rules', body);
  }

  public update(id: Rule['id'], body: UpdateRuleBody): Observable<Rule> {
    return this.api.patch<Rule>(`/rules/${id}`, body);
  }

  public apply(): Observable<ApplyRulesResponse> {
    return this.api.post<ApplyRulesResponse>('/rules/apply');
  }

  public listAccounts(): Observable<Account[]> {
    return this.api
      .get<Account[]>('/accounts')
      .pipe(map((accounts) => accounts.map(AccountsMapper.toAccount)));
  }

  public listCommitments(): Observable<Commitment[]> {
    return this.api.get<Commitment[]>('/commitments');
  }

  public listCategories(): Observable<Category[]> {
    return this.api
      .get<Category[]>('/categories')
      .pipe(map((categories) => categories.map(CategoriesMapper.toCategory)));
  }
}
