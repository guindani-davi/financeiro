import type { DailyPlanningResult } from '../services/i.commitments.service.js';

export abstract class IPlanningJobsController {
  public abstract dailyPlanning(): Promise<DailyPlanningResult>;
}
