import type { PeriodReport } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { PeriodReportQueryDTO } from '../dtos/report.dtos.js';

export abstract class IReportsController {
  public abstract period(
    query: PeriodReportQueryDTO,
    context: RequestContext,
  ): Promise<PeriodReport>;
}
