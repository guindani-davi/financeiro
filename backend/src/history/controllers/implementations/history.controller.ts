import { type HistoryEvent, HistoryKind } from '@financeiro/shared';
import { Controller, Get, Param, ParseEnumPipe, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { IHistoryService } from '../../services/i.history.service.js';
import { IHistoryController } from '../i.history.controller.js';

@Controller('history')
export class HistoryController extends IHistoryController {
  private readonly historyService: IHistoryService;

  public constructor(historyService: IHistoryService) {
    super();
    this.historyService = historyService;
  }

  /** Histórico de um registro (UC-63). */
  @Get(':kind/:id')
  public history(
    @Param('kind', new ParseEnumPipe(HistoryKind)) kind: HistoryKind,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() context: RequestContext,
  ): Promise<HistoryEvent[]> {
    return this.historyService.history(kind, id, context);
  }
}
