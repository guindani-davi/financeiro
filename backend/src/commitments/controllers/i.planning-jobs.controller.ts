import type { DailyNotificationsResult } from '../../notifications/services/i.notifications.service.js';
import type { DailyPlanningResult } from '../services/i.commitments.service.js';

export type DailyPlanningJobResult = DailyPlanningResult & DailyNotificationsResult;

export abstract class IPlanningJobsController {
  public abstract dailyPlanning(): Promise<DailyPlanningJobResult>;
}
