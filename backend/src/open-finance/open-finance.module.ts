import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { InstitutionsModule } from '../institutions/institutions.module.js';
import { RulesModule } from '../rules/rules.module.js';
import { OpenFinanceJobsController } from './controllers/implementations/open-finance-jobs.controller.js';
import { OpenFinanceController } from './controllers/implementations/open-finance.controller.js';
import { CronSecretGuard } from '../common/guards/cron-secret.guard.js';
import { IOpenFinanceRepository } from './repositories/i.open-finance.repository.js';
import { OpenFinanceRepository } from './repositories/implementations/open-finance.repository.js';
import { IOpenFinanceSyncService } from './services/i.open-finance-sync.service.js';
import { IOpenFinanceService } from './services/i.open-finance.service.js';
import { OpenFinanceSyncService } from './services/implementations/open-finance-sync.service.js';
import { OpenFinanceService } from './services/implementations/open-finance.service.js';
import { PluggyApiKeys } from './services/pluggy-api-keys.js';

@Module({
  imports: [AccountsModule, InstitutionsModule, RulesModule],
  controllers: [OpenFinanceController, OpenFinanceJobsController],
  providers: [
    { provide: IOpenFinanceRepository, useClass: OpenFinanceRepository },
    { provide: IOpenFinanceService, useClass: OpenFinanceService },
    { provide: IOpenFinanceSyncService, useClass: OpenFinanceSyncService },
    PluggyApiKeys,
    CronSecretGuard,
  ],
})
export class OpenFinanceModule {}
