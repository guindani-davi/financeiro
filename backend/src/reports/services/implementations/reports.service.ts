import {
  CategoryKind,
  type PeriodReport,
  type PeriodReportQuery,
  REPORT_MAX_MONTHS,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { AllowancePrivacyPolicy } from '../../../transactions/policies/allowance-privacy.policy.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import { monthsBetween, periodReport } from '../../policies/period-report.js';
import { IReportsRepository } from '../../repositories/i.reports.repository.js';
import { IReportsService } from '../i.reports.service.js';

@Injectable()
export class ReportsService extends IReportsService {
  private readonly repository: IReportsRepository;
  private readonly usersService: IUsersService;
  private readonly privacy: AllowancePrivacyPolicy;

  public constructor(
    repository: IReportsRepository,
    usersService: IUsersService,
    privacy: AllowancePrivacyPolicy,
  ) {
    super();
    this.repository = repository;
    this.usersService = usersService;
    this.privacy = privacy;
  }

  public async period(query: PeriodReportQuery, context: RequestContext): Promise<PeriodReport> {
    if (query.to < query.from) {
      throw new ValidationFailedException(['to: o fim do período vem antes do início']);
    }
    if (monthsBetween(query.from, query.to).length > REPORT_MAX_MONTHS) {
      throw new ValidationFailedException([`to: o período vai até ${REPORT_MAX_MONTHS} meses`]);
    }
    const [rows, users] = await Promise.all([
      this.repository.totals(query.from, query.to),
      this.usersService.listActiveSafe(),
    ]);
    const nameOf = (userId: string) => users.find((user) => user.id === userId)?.name ?? 'Outro';
    return periodReport({
      from: query.from,
      to: query.to,
      rows,
      viewerId: context.userId,
      ...(query.ownerId !== undefined && { ownerId: query.ownerId }),
      ...(query.accountId !== undefined && { accountId: query.accountId }),
      privacy: this.privacy,
      privateLabel: (kind, ownerId) =>
        `${kind === CategoryKind.EXPENSE ? 'Mesada' : 'Privado'} — ${nameOf(ownerId)}`,
    });
  }
}
