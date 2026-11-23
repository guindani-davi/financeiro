import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { InstitutionsModule } from '../institutions/institutions.module.js';
import { OpenFinanceController } from './controllers/implementations/open-finance.controller.js';
import { IOpenFinanceRepository } from './repositories/i.open-finance.repository.js';
import { OpenFinanceRepository } from './repositories/implementations/open-finance.repository.js';
import { IOpenFinanceService } from './services/i.open-finance.service.js';
import { OpenFinanceService } from './services/implementations/open-finance.service.js';

@Module({
  imports: [AccountsModule, InstitutionsModule],
  controllers: [OpenFinanceController],
  providers: [
    { provide: IOpenFinanceRepository, useClass: OpenFinanceRepository },
    { provide: IOpenFinanceService, useClass: OpenFinanceService },
  ],
})
export class OpenFinanceModule {}
