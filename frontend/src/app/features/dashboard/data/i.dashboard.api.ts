import type { MonthDashboard } from '@financeiro/shared';
import type { Observable } from 'rxjs';

/** Rota /api/dashboard. */
export abstract class IDashboardApi {
  /** `referenceMonth` no formato `AAAA-MM-01`. */
  public abstract getMonth(referenceMonth: string): Observable<MonthDashboard>;
}
