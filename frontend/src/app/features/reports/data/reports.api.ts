import { inject, Injectable } from '@angular/core';
import type { Account, PeriodReport, PeriodReportQuery, SafeUser } from '@financeiro/shared';
import type { Observable } from 'rxjs';
import { ApiClient } from '../../../core/http/api-client';

/** Rotas /api/reports (UC-61), /api/accounts e /api/users (para os filtros). */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly api = inject(ApiClient);

  public period(query: PeriodReportQuery): Observable<PeriodReport> {
    const params = new URLSearchParams({ from: query.from, to: query.to });
    if (query.ownerId) params.set('ownerId', query.ownerId);
    if (query.accountId) params.set('accountId', query.accountId);
    return this.api.get<PeriodReport>(`/reports?${params.toString()}`);
  }

  /** Só os campos de dados (sem os métodos do modelo). */
  public listAccounts(): Observable<Account[]> {
    return this.api.get<Account[]>('/accounts');
  }

  public listUsers(): Observable<SafeUser[]> {
    return this.api.get<SafeUser[]>('/users');
  }
}
