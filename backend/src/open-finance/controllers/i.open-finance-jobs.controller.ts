import type { SyncAllResult } from '../services/i.open-finance-sync.service.js';

export abstract class IOpenFinanceJobsController {
  public abstract syncAll(): Promise<SyncAllResult>;
}
