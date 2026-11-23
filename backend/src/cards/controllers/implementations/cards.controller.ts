import type { CardSummary } from '@financeiro/shared';
import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { ICardsService } from '../../services/i.cards.service.js';
import { ICardsController } from '../i.cards.controller.js';

@Controller('accounts')
export class CardsController extends ICardsController {
  private readonly cardsService: ICardsService;

  public constructor(cardsService: ICardsService) {
    super();
    this.cardsService = cardsService;
  }

  /** Faturas e parcelamentos do cartão (UC-18). */
  @Get(':id/card-summary')
  public summary(
    @Param('id', ParseUUIDPipe) accountId: string,
    @CurrentUser() context: RequestContext,
  ): Promise<CardSummary> {
    return this.cardsService.summary(accountId, context);
  }
}
