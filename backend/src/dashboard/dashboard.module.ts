import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { BudgetModule } from '../budget/budget.module.js';
import { CardsModule } from '../cards/cards.module.js';
import { ReceivablesModule } from '../receivables/receivables.module.js';
import { ReservesModule } from '../reserves/reserves.module.js';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { UsersModule } from '../users/users.module.js';
import { DashboardController } from './controllers/implementations/dashboard.controller.js';
import { IDashboardRepository } from './repositories/i.dashboard.repository.js';
import { DashboardRepository } from './repositories/implementations/dashboard.repository.js';
import { IDashboardService } from './services/i.dashboard.service.js';
import { DashboardService } from './services/implementations/dashboard.service.js';

@Module({
  imports: [
    AccountsModule,
    UsersModule,
    TransactionsModule,
    BudgetModule,
    ReceivablesModule,
    ReservesModule,
    CardsModule,
  ],
  controllers: [DashboardController],
  providers: [
    { provide: IDashboardRepository, useClass: DashboardRepository },
    { provide: IDashboardService, useClass: DashboardService },
  ],
})
export class DashboardModule {}
