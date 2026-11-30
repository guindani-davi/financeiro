import { Module } from '@nestjs/common';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { UsersModule } from '../users/users.module.js';
import { ReportsController } from './controllers/implementations/reports.controller.js';
import { IReportsRepository } from './repositories/i.reports.repository.js';
import { ReportsRepository } from './repositories/implementations/reports.repository.js';
import { IReportsService } from './services/i.reports.service.js';
import { ReportsService } from './services/implementations/reports.service.js';

@Module({
  imports: [UsersModule, TransactionsModule],
  controllers: [ReportsController],
  providers: [
    { provide: IReportsRepository, useClass: ReportsRepository },
    { provide: IReportsService, useClass: ReportsService },
  ],
})
export class ReportsModule {}
