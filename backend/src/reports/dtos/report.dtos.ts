import { type PeriodReportQuery, REPORT_SHARED_OWNER } from '@financeiro/shared';
import { IsISO8601, IsOptional, IsUUID, Matches, ValidateIf } from 'class-validator';

const FIRST_OF_MONTH = /^\d{4}-\d{2}-01$/;
const MONTH_MESSAGE = 'deve ser o dia 1 do mês (AAAA-MM-01)';

export class PeriodReportQueryDTO implements PeriodReportQuery {
  @Matches(FIRST_OF_MONTH, { message: `from ${MONTH_MESSAGE}` })
  @IsISO8601({ strict: true })
  public from!: string;

  @Matches(FIRST_OF_MONTH, { message: `to ${MONTH_MESSAGE}` })
  @IsISO8601({ strict: true })
  public to!: string;

  /** Id do usuário ou `shared`. */
  @IsOptional()
  @ValidateIf((_, value) => value !== REPORT_SHARED_OWNER)
  @IsUUID('all')
  public ownerId?: string;

  @IsOptional()
  @IsUUID('all')
  public accountId?: string;
}
