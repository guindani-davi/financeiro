import { Controller, Get, UseGuards } from '@nestjs/common';
import { Public } from '../../../auth/decorators/public/public.decorator.js';
import { CronSecretGuard } from '../../../common/guards/cron-secret.guard.js';
import {
  type DailyPlanningResult,
  ICommitmentsService,
} from '../../services/i.commitments.service.js';
import { IPlanningJobsController } from '../i.planning-jobs.controller.js';

/** Job diário do planejamento (UC-31; diagrama plan-job-diario). Protegido pelo CRON_SECRET. */
@Controller('jobs')
@Public()
@UseGuards(CronSecretGuard)
export class PlanningJobsController extends IPlanningJobsController {
  private readonly commitmentsService: ICommitmentsService;

  public constructor(commitmentsService: ICommitmentsService) {
    super();
    this.commitmentsService = commitmentsService;
  }

  /** Diário (vercel.json), uma hora depois da sincronização. */
  @Get('daily-planning')
  public dailyPlanning(): Promise<DailyPlanningResult> {
    return this.commitmentsService.runDailyPlanning();
  }
}
