import type { PeriodReport, PeriodReportQuery } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Relatórios (UC-61): despesas por categoria, evolução e receitas por fonte, com P2 (G37). */
export abstract class IReportsService {
  public abstract period(query: PeriodReportQuery, context: RequestContext): Promise<PeriodReport>;
}
