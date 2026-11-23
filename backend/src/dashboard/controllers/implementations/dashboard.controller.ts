import type { MonthDashboard } from '@financeiro/shared';
import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { DashboardQueryDTO } from '../../dtos/dashboard.dtos.js';
import { IDashboardService } from '../../services/i.dashboard.service.js';
import { IDashboardController } from '../i.dashboard.controller.js';

@Controller('dashboard')
export class DashboardController extends IDashboardController {
  private readonly dashboardService: IDashboardService;

  public constructor(dashboardService: IDashboardService) {
    super();
    this.dashboardService = dashboardService;
  }

  @Get()
  public getMonth(
    @Query() query: DashboardQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<MonthDashboard> {
    return this.dashboardService.getMonth(query.referenceMonth, context);
  }
}
