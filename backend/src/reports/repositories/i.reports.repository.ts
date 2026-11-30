import type { ReportRow } from '../policies/period-report.js';

export abstract class IReportsRepository {
  /** `get_report_totals`: por mês, subcategoria, conta e dono (a privacidade fica no serviço). */
  public abstract totals(from: string, to: string): Promise<ReportRow[]>;
}
