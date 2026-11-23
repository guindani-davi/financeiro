import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { MatchesController } from './controllers/implementations/matches.controller.js';
import { IMatchesRepository } from './repositories/i.matches.repository.js';
import { MatchesRepository } from './repositories/implementations/matches.repository.js';
import { IMatchesService } from './services/i.matches.service.js';
import { MatchesService } from './services/implementations/matches.service.js';

@Module({
  imports: [AccountsModule, TransactionsModule],
  controllers: [MatchesController],
  providers: [
    { provide: IMatchesRepository, useClass: MatchesRepository },
    { provide: IMatchesService, useClass: MatchesService },
  ],
})
export class MatchesModule {}
