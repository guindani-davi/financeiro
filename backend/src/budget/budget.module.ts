import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module.js';
import { UsersModule } from '../users/users.module.js';
import { AllowancesController } from './controllers/implementations/allowances.controller.js';
import { BudgetController } from './controllers/implementations/budget.controller.js';
import { IBudgetRepository } from './repositories/i.budget.repository.js';
import { BudgetRepository } from './repositories/implementations/budget.repository.js';
import { IBudgetService } from './services/i.budget.service.js';
import { BudgetService } from './services/implementations/budget.service.js';

@Module({
  imports: [CategoriesModule, UsersModule],
  controllers: [BudgetController, AllowancesController],
  providers: [
    { provide: IBudgetRepository, useClass: BudgetRepository },
    { provide: IBudgetService, useClass: BudgetService },
  ],
  exports: [IBudgetService],
})
export class BudgetModule {}
