import type { MonthDashboard } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

export abstract class IDashboardService {
  /** Painel da competência (`AAAA-MM-01`) como quem pede pode vê-lo. */
  public abstract getMonth(
    referenceMonth: string,
    context: RequestContext,
  ): Promise<MonthDashboard>;
}
