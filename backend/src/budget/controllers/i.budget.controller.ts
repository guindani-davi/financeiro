import type { BudgetLine, BudgetMonth } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  BudgetMonthParamsDTO,
  BudgetMonthQueryDTO,
  BudgetOverrideParamsDTO,
  SaveBudgetLineBodyDTO,
  SaveBudgetOverrideBodyDTO,
  SetBudgetModeBodyDTO,
} from '../dtos/budget.dtos.js';

export abstract class IBudgetController {
  public abstract getMonth(
    params: BudgetMonthParamsDTO,
    query: BudgetMonthQueryDTO,
    context: RequestContext,
  ): Promise<BudgetMonth>;

  public abstract setMode(
    params: BudgetMonthParamsDTO,
    body: SetBudgetModeBodyDTO,
    context: RequestContext,
  ): Promise<void>;

  public abstract saveOverride(
    params: BudgetOverrideParamsDTO,
    body: SaveBudgetOverrideBodyDTO,
    context: RequestContext,
  ): Promise<void>;

  public abstract deleteOverride(params: BudgetOverrideParamsDTO): Promise<void>;

  public abstract lines(): Promise<BudgetLine[]>;

  public abstract saveLine(body: SaveBudgetLineBodyDTO, context: RequestContext): Promise<void>;
}
