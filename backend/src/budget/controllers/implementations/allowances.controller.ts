import type { AllowanceSummary, AllowanceVersion } from '@financeiro/shared';
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { AllowanceSummaryQueryDTO, SaveAllowanceBodyDTO } from '../../dtos/budget.dtos.js';
import { IBudgetService } from '../../services/i.budget.service.js';
import { IAllowancesController } from '../i.allowances.controller.js';

/** Mesadas (UC-36). */
@Controller('allowances')
export class AllowancesController extends IAllowancesController {
  private readonly budgetService: IBudgetService;

  public constructor(budgetService: IBudgetService) {
    super();
    this.budgetService = budgetService;
  }

  @Get()
  public list(): Promise<AllowanceVersion[]> {
    return this.budgetService.allowances();
  }

  /** Nova versão do valor "a partir de" (G16). */
  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  public save(
    @Body() body: SaveAllowanceBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.budgetService.saveAllowance(body, context);
  }

  @Get('summary')
  public summary(
    @Query() query: AllowanceSummaryQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<AllowanceSummary> {
    return this.budgetService.allowanceSummary(query.referenceMonth, context);
  }
}
