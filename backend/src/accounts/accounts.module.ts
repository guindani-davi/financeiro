import { Module } from '@nestjs/common';
import { InstitutionsModule } from '../institutions/institutions.module.js';
import { UsersModule } from '../users/users.module.js';
import { AccountsController } from './controllers/implementations/accounts.controller.js';
import { AccountMapper } from './mappers/account.mapper.js';
import { IAccountsRepository } from './repositories/i.accounts.repository.js';
import { AccountsRepository } from './repositories/implementations/accounts.repository.js';
import { IAccountsService } from './services/i.accounts.service.js';
import { AccountsService } from './services/implementations/accounts.service.js';

@Module({
  imports: [InstitutionsModule, UsersModule],
  controllers: [AccountsController],
  providers: [
    AccountMapper,
    { provide: IAccountsRepository, useClass: AccountsRepository },
    { provide: IAccountsService, useClass: AccountsService },
  ],
  exports: [IAccountsService],
})
export class AccountsModule {}
