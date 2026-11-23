import type { MonthDashboard } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { DashboardQueryDTO } from '../dtos/dashboard.dtos.js';

export abstract class IDashboardController {
  public abstract getMonth(
    query: DashboardQueryDTO,
    context: RequestContext,
  ): Promise<MonthDashboard>;
}
