import { Controller, Get, UseGuards } from '@nestjs/common';
import { Public } from '../../../auth/decorators/public/public.decorator.js';
import { CronSecretGuard } from '../../../common/guards/cron-secret.guard.js';
import { INotificationsService } from '../../../notifications/services/i.notifications.service.js';
import { ICommitmentsService } from '../../services/i.commitments.service.js';
import {
  type DailyPlanningJobResult,
  IPlanningJobsController,
} from '../i.planning-jobs.controller.js';

/** Job diário do planejamento (UC-31; diagrama plan-job-diario). Protegido pelo CRON_SECRET. */
@Controller('jobs')
@Public()
@UseGuards(CronSecretGuard)
export class PlanningJobsController extends IPlanningJobsController {
  private readonly commitmentsService: ICommitmentsService;
  private readonly notificationsService: INotificationsService;

  public constructor(
    commitmentsService: ICommitmentsService,
    notificationsService: INotificationsService,
  ) {
    super();
    this.commitmentsService = commitmentsService;
    this.notificationsService = notificationsService;
  }

  /**
   * Diário (vercel.json, 10h UTC = 7h em São Paulo): gera as contas do mês e do seguinte e
   * depois os avisos e o e-mail-resumo (UC-31, UC-38, UC-64).
   */
  @Get('daily-planning')
  public async dailyPlanning(): Promise<DailyPlanningJobResult> {
    const planning = await this.commitmentsService.runDailyPlanning();
    const notifications = await this.notificationsService.runDaily();
    return { ...planning, ...notifications };
  }
}
