import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { InvestmentsController } from './controllers/implementations/investments.controller.js';
import { InvestmentMapper } from './mappers/investment.mapper.js';
import { IInvestmentsRepository } from './repositories/i.investments.repository.js';
import { InvestmentsRepository } from './repositories/implementations/investments.repository.js';
import { IInvestmentsService } from './services/i.investments.service.js';
import { InvestmentsService } from './services/implementations/investments.service.js';

@Module({
  imports: [AccountsModule],
  controllers: [InvestmentsController],
  providers: [
    InvestmentMapper,
    { provide: IInvestmentsRepository, useClass: InvestmentsRepository },
    { provide: IInvestmentsService, useClass: InvestmentsService },
  ],
  exports: [IInvestmentsService],
})
export class InvestmentsModule {}
