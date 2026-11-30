import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { CardsController } from './controllers/implementations/cards.controller.js';
import { ICardsRepository } from './repositories/i.cards.repository.js';
import { CardsRepository } from './repositories/implementations/cards.repository.js';
import { ICardsService } from './services/i.cards.service.js';
import { CardsService } from './services/implementations/cards.service.js';

@Module({
  imports: [AccountsModule],
  controllers: [CardsController],
  providers: [
    { provide: ICardsRepository, useClass: CardsRepository },
    { provide: ICardsService, useClass: CardsService },
  ],
  exports: [ICardsService],
})
export class CardsModule {}
