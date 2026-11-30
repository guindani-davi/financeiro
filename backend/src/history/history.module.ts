import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { ReservesModule } from '../reserves/reserves.module.js';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { UsersModule } from '../users/users.module.js';
import { HistoryController } from './controllers/implementations/history.controller.js';
import { IHistoryRepository } from './repositories/i.history.repository.js';
import { HistoryRepository } from './repositories/implementations/history.repository.js';
import { IHistoryService } from './services/i.history.service.js';
import { HistoryService } from './services/implementations/history.service.js';

@Module({
  imports: [TransactionsModule, AccountsModule, CategoriesModule, ReservesModule, UsersModule],
  controllers: [HistoryController],
  providers: [
    { provide: IHistoryRepository, useClass: HistoryRepository },
    { provide: IHistoryService, useClass: HistoryService },
  ],
})
export class HistoryModule {}
