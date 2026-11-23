import { inject, Injectable } from '@angular/core';
import type { MonthDashboard } from '@financeiro/shared';
import type { Observable } from 'rxjs';
import { ApiClient } from '../../../../core/http/api-client';
import { IDashboardApi } from '../i.dashboard.api';

@Injectable()
export class DashboardHttpApi extends IDashboardApi {
  private readonly api = inject(ApiClient);

  /** O painel só tem dados (sem métodos): o JSON já é o modelo. */
  public getMonth(referenceMonth: string): Observable<MonthDashboard> {
    return this.api.get<MonthDashboard>(
      `/dashboard?referenceMonth=${encodeURIComponent(referenceMonth)}`,
    );
  }
}
