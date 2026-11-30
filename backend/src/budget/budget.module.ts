import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { ReservesModule } from '../reserves/reserves.module.js';
import { UsersModule } from '../users/users.module.js';
import { AllocationsController } from './controllers/implementations/allocations.controller.js';
import { AllowancesController } from './controllers/implementations/allowances.controller.js';
import { BudgetController } from './controllers/implementations/budget.controller.js';
import { IAllocationsRepository } from './repositories/i.allocations.repository.js';
import { AllocationsRepository } from './repositories/implementations/allocations.repository.js';
import { IBudgetRepository } from './repositories/i.budget.repository.js';
import { BudgetRepository } from './repositories/implementations/budget.repository.js';
import { IAllocationsService } from './services/i.allocations.service.js';
import { AllocationsService } from './services/implementations/allocations.service.js';
import { IBudgetService } from './services/i.budget.service.js';
import { BudgetService } from './services/implementations/budget.service.js';

@Module({
  imports: [CategoriesModule, UsersModule, AccountsModule, ReservesModule],
  controllers: [BudgetController, AllowancesController, AllocationsController],
  providers: [
    { provide: IBudgetRepository, useClass: BudgetRepository },
    { provide: IBudgetService, useClass: BudgetService },
    { provide: IAllocationsRepository, useClass: AllocationsRepository },
    { provide: IAllocationsService, useClass: AllocationsService },
  ],
  exports: [IBudgetService],
})
export class BudgetModule {}
