import type { CommitmentOccurrence, OccurrenceSuggestion, Transaction } from '@financeiro/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import {
  DismissOccurrenceSuggestionBodyDTO,
  OccurrencesQueryDTO,
  ReopenOccurrenceBodyDTO,
  SettleOccurrenceBodyDTO,
  SkipOccurrenceBodyDTO,
  UpdateOccurrenceBodyDTO,
} from '../../dtos/commitment.dtos.js';
import { ICommitmentsService } from '../../services/i.commitments.service.js';
import { ICommitmentOccurrencesController } from '../i.commitment-occurrences.controller.js';

@Controller('commitment-occurrences')
export class CommitmentOccurrencesController extends ICommitmentOccurrencesController {
  private readonly commitmentsService: ICommitmentsService;

  public constructor(commitmentsService: ICommitmentsService) {
    super();
    this.commitmentsService = commitmentsService;
  }

  @Get()
  public list(
    @Query() query: OccurrencesQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<CommitmentOccurrence[]> {
    return this.commitmentsService.listOccurrences(query.referenceMonth, context);
  }

  /** Sugestões de vínculo de quem pede (UC-32). Aceitar = `POST :id/settle`. */
  @Get('suggestions')
  public suggestions(@CurrentUser() context: RequestContext): Promise<OccurrenceSuggestion[]> {
    return this.commitmentsService.listSuggestions(context);
  }

  @Post('suggestions/dismiss')
  @HttpCode(HttpStatus.NO_CONTENT)
  public dismissSuggestion(
    @Body() body: DismissOccurrenceSuggestionBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.commitmentsService.dismissSuggestion(body, context);
  }

  @Patch(':id')
  public update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateOccurrenceBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<CommitmentOccurrence> {
    return this.commitmentsService.updateOccurrence(id, body, context);
  }

  @Post(':id/settle')
  @HttpCode(HttpStatus.OK)
  public settle(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SettleOccurrenceBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<CommitmentOccurrence> {
    return this.commitmentsService.settle(id, body, context);
  }

  @Post(':id/skip')
  @HttpCode(HttpStatus.OK)
  public skip(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SkipOccurrenceBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<CommitmentOccurrence> {
    return this.commitmentsService.skip(id, body, context);
  }

  @Post(':id/reopen')
  @HttpCode(HttpStatus.OK)
  public reopen(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReopenOccurrenceBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<CommitmentOccurrence> {
    return this.commitmentsService.reopen(id, body, context);
  }

  /** Transações que podem pagar a ocorrência (UC-32). */
  @Get(':id/candidates')
  public candidates(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() context: RequestContext,
  ): Promise<Transaction[]> {
    return this.commitmentsService.candidates(id, context);
  }
}
