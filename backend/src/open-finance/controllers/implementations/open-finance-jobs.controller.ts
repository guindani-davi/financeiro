import { Controller, Get, UseGuards } from '@nestjs/common';
import { Public } from '../../../auth/decorators/public/public.decorator.js';
import { CronSecretGuard } from '../../../common/guards/cron-secret.guard.js';
import { IOpenFinanceJobsController } from '../i.open-finance-jobs.controller.js';
import {
  IOpenFinanceSyncService,
  type SyncAllResult,
} from '../../services/i.open-finance-sync.service.js';

/** Rotas do cron da Vercel (sem usuário: protegidas pelo CRON_SECRET). */
@Controller('jobs')
@Public()
@UseGuards(CronSecretGuard)
export class OpenFinanceJobsController extends IOpenFinanceJobsController {
  private readonly syncService: IOpenFinanceSyncService;

  public constructor(syncService: IOpenFinanceSyncService) {
    super();
    this.syncService = syncService;
  }

  /** Diário (vercel.json). O cron da Vercel chama com GET. */
  @Get('open-finance-sync')
  public syncAll(): Promise<SyncAllResult> {
    return this.syncService.syncAll();
  }
}
