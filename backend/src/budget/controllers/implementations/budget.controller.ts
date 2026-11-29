import type { BudgetLine, BudgetMonth } from '@financeiro/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import {
  BudgetMonthParamsDTO,
  BudgetMonthQueryDTO,
  BudgetOverrideParamsDTO,
  SaveBudgetLineBodyDTO,
  SaveBudgetOverrideBodyDTO,
  SetBudgetModeBodyDTO,
} from '../../dtos/budget.dtos.js';
import { IBudgetService } from '../../services/i.budget.service.js';
import { IBudgetController } from '../i.budget.controller.js';

@Controller('budget')
export class BudgetController extends IBudgetController {
  private readonly budgetService: IBudgetService;

  public constructor(budgetService: IBudgetService) {
    super();
    this.budgetService = budgetService;
  }

  /** Previsto × realizado do mês (UC-35). */
  @Get('months/:referenceMonth')
  public getMonth(
    @Param() params: BudgetMonthParamsDTO,
    @Query() query: BudgetMonthQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<BudgetMonth> {
    return this.budgetService.getMonth(params.referenceMonth, context, query.scope);
  }

  /** Normal ou Emergência (UC-34). */
  @Put('months/:referenceMonth/mode')
  @HttpCode(HttpStatus.NO_CONTENT)
  public setMode(
    @Param() params: BudgetMonthParamsDTO,
    @Body() body: SetBudgetModeBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.budgetService.setMode(params.referenceMonth, body, context);
  }

  /** Ajuste só deste mês. */
  @Put('months/:referenceMonth/overrides/:categoryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  public saveOverride(
    @Param() params: BudgetOverrideParamsDTO,
    @Body() body: SaveBudgetOverrideBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.budgetService.saveOverride(params.referenceMonth, params.categoryId, body, context);
  }

  /** Desfaz o ajuste: volta a valer a linha. */
  @Delete('months/:referenceMonth/overrides/:categoryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  public deleteOverride(@Param() params: BudgetOverrideParamsDTO): Promise<void> {
    return this.budgetService.deleteOverride(params.referenceMonth, params.categoryId);
  }

  @Get('lines')
  public lines(): Promise<BudgetLine[]> {
    return this.budgetService.lines();
  }

  /** Nova versão "a partir de" (G16). */
  @Post('lines')
  @HttpCode(HttpStatus.NO_CONTENT)
  public saveLine(
    @Body() body: SaveBudgetLineBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.budgetService.saveLine(body, context);
  }
}
