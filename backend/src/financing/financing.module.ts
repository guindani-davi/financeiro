import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { FinancingController } from './controllers/implementations/financing.controller.js';
import { IFinancingRepository } from './repositories/i.financing.repository.js';
import { FinancingRepository } from './repositories/implementations/financing.repository.js';
import { IFinancingService } from './services/i.financing.service.js';
import { FinancingService } from './services/implementations/financing.service.js';

@Module({
  imports: [AccountsModule, TransactionsModule],
  controllers: [FinancingController],
  providers: [
    { provide: IFinancingRepository, useClass: FinancingRepository },
    { provide: IFinancingService, useClass: FinancingService },
  ],
})
export class FinancingModule {}
