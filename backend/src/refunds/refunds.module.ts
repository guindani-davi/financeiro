import { Module } from '@nestjs/common';
import { PeopleModule } from '../people/people.module.js';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { RefundsController } from './controllers/implementations/refunds.controller.js';
import { IRefundsRepository } from './repositories/i.refunds.repository.js';
import { RefundsRepository } from './repositories/implementations/refunds.repository.js';
import { IRefundsService } from './services/i.refunds.service.js';
import { RefundsService } from './services/implementations/refunds.service.js';

@Module({
  imports: [TransactionsModule, PeopleModule],
  controllers: [RefundsController],
  providers: [
    { provide: IRefundsRepository, useClass: RefundsRepository },
    { provide: IRefundsService, useClass: RefundsService },
  ],
  exports: [IRefundsRepository, IRefundsService],
})
export class RefundsModule {}
