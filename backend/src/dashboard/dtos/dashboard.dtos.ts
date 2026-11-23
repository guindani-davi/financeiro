import { IsISO8601, Matches } from 'class-validator';

export class DashboardQueryDTO {
  @Matches(/^\d{4}-\d{2}-01$/, { message: 'referenceMonth deve ser o dia 1 (AAAA-MM-01)' })
  @IsISO8601({ strict: true })
  public referenceMonth!: string;
}
