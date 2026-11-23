import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { RulesController } from './controllers/implementations/rules.controller.js';
import { IRulesRepository } from './repositories/i.rules.repository.js';
import { RulesRepository } from './repositories/implementations/rules.repository.js';
import { IRulesService } from './services/i.rules.service.js';
import { RulesService } from './services/implementations/rules.service.js';

@Module({
  imports: [AccountsModule, CategoriesModule],
  controllers: [RulesController],
  providers: [
    { provide: IRulesRepository, useClass: RulesRepository },
    { provide: IRulesService, useClass: RulesService },
  ],
  exports: [IRulesService],
})
export class RulesModule {}
