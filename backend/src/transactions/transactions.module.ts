import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { PeopleModule } from '../people/people.module.js';
import { TransactionsController } from './controllers/implementations/transactions.controller.js';
import { TransactionMapper } from './mappers/transaction.mapper.js';
import { AllowancePrivacyPolicy } from './policies/allowance-privacy.policy.js';
import { TransactionWritePolicy } from './policies/transaction-write.policy.js';
import { ITransactionsRepository } from './repositories/i.transactions.repository.js';
import { TransactionsRepository } from './repositories/implementations/transactions.repository.js';
import { ITransactionsService } from './services/i.transactions.service.js';
import { TransactionsService } from './services/implementations/transactions.service.js';

@Module({
  imports: [AccountsModule, CategoriesModule, PeopleModule],
  controllers: [TransactionsController],
  providers: [
    TransactionMapper,
    AllowancePrivacyPolicy,
    TransactionWritePolicy,
    { provide: ITransactionsRepository, useClass: TransactionsRepository },
    { provide: ITransactionsService, useClass: TransactionsService },
  ],
  exports: [ITransactionsService, AllowancePrivacyPolicy],
})
export class TransactionsModule {}
