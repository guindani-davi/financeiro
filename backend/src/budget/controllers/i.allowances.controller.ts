import type { AllowanceSummary, AllowanceVersion } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { AllowanceSummaryQueryDTO, SaveAllowanceBodyDTO } from '../dtos/budget.dtos.js';

export abstract class IAllowancesController {
  public abstract list(): Promise<AllowanceVersion[]>;

  public abstract save(body: SaveAllowanceBodyDTO, context: RequestContext): Promise<void>;

  public abstract summary(
    query: AllowanceSummaryQueryDTO,
    context: RequestContext,
  ): Promise<AllowanceSummary>;
}
