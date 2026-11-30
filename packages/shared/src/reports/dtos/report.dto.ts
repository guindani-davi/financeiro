/** Pessoa do filtro (G38): um usuário (dono da conta) ou `shared` (conta do casal). */
export const REPORT_SHARED_OWNER = 'shared';

/** Até 3 anos por relatório. */
export const REPORT_MAX_MONTHS = 36;

export interface PeriodReportQuery {
  /** `AAAA-MM-01`. */
  from: string;
  /** `AAAA-MM-01`, não antes de `from`. */
  to: string;
  /** Id do usuário ou `shared`; ausente = todos. */
  ownerId?: string;
  /** Ausente = todas. */
  accountId?: string;
}
