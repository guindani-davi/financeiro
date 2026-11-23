import type { ApplyRulesResponse, Rule } from '@financeiro/shared';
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
} from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { CreateRuleBodyDTO, UpdateRuleBodyDTO } from '../../dtos/rule.dtos.js';
import { IRulesService } from '../../services/i.rules.service.js';
import { IRulesController } from '../i.rules.controller.js';

@Controller('rules')
export class RulesController extends IRulesController {
  private readonly rulesService: IRulesService;

  public constructor(rulesService: IRulesService) {
    super();
    this.rulesService = rulesService;
  }

  @Get()
  public list(@CurrentUser() context: RequestContext): Promise<Rule[]> {
    return this.rulesService.list(context);
  }

  @Post()
  public create(
    @Body() body: CreateRuleBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Rule> {
    return this.rulesService.create(body, context);
  }

  /** "Aplicar regras" na caixa de entrada de quem pede. */
  @Post('apply')
  @HttpCode(HttpStatus.OK)
  public apply(@CurrentUser() context: RequestContext): Promise<ApplyRulesResponse> {
    return this.rulesService.applyToInbox(context);
  }

  @Patch(':id')
  public update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateRuleBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Rule> {
    return this.rulesService.update(id, body, context);
  }
}
