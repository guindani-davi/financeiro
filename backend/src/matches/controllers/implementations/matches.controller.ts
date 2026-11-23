import type { MatchSuggestion } from '@financeiro/shared';
import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { AcceptMatchBodyDTO, MatchRefDTO } from '../../dtos/match.dtos.js';
import { IMatchesService } from '../../services/i.matches.service.js';
import { IMatchesController } from '../i.matches.controller.js';

@Controller('matches')
export class MatchesController extends IMatchesController {
  private readonly matchesService: IMatchesService;

  public constructor(matchesService: IMatchesService) {
    super();
    this.matchesService = matchesService;
  }

  @Get()
  public list(@CurrentUser() context: RequestContext): Promise<MatchSuggestion[]> {
    return this.matchesService.list(context);
  }

  @Post('accept')
  @HttpCode(HttpStatus.NO_CONTENT)
  public accept(
    @Body() body: AcceptMatchBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.matchesService.accept(body, context);
  }

  @Post('dismiss')
  @HttpCode(HttpStatus.NO_CONTENT)
  public dismiss(@Body() body: MatchRefDTO, @CurrentUser() context: RequestContext): Promise<void> {
    return this.matchesService.dismiss(body, context);
  }
}
