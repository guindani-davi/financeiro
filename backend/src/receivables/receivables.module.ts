import { Module } from '@nestjs/common';
import { PeopleModule } from '../people/people.module.js';
import { RefundsModule } from '../refunds/refunds.module.js';
import { ReceivablesController } from './controllers/implementations/receivables.controller.js';
import { IReceivablesRepository } from './repositories/i.receivables.repository.js';
import { ReceivablesRepository } from './repositories/implementations/receivables.repository.js';
import { IReceivablesService } from './services/i.receivables.service.js';
import { ReceivablesService } from './services/implementations/receivables.service.js';

@Module({
  imports: [PeopleModule, RefundsModule],
  controllers: [ReceivablesController],
  providers: [
    { provide: IReceivablesRepository, useClass: ReceivablesRepository },
    { provide: IReceivablesService, useClass: ReceivablesService },
  ],
  exports: [IReceivablesService],
})
export class ReceivablesModule {}
