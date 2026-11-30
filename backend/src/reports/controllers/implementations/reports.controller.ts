import type { PeriodReport } from '@financeiro/shared';
import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { PeriodReportQueryDTO } from '../../dtos/report.dtos.js';
import { IReportsService } from '../../services/i.reports.service.js';
import { IReportsController } from '../i.reports.controller.js';

@Controller('reports')
export class ReportsController extends IReportsController {
  private readonly reportsService: IReportsService;

  public constructor(reportsService: IReportsService) {
    super();
    this.reportsService = reportsService;
  }

  /** Relatórios do período (UC-61). */
  @Get()
  public period(
    @Query() query: PeriodReportQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<PeriodReport> {
    return this.reportsService.period(query, context);
  }
}
