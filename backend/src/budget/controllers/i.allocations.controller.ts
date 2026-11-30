import type { AllocationCandidate, AllowanceAllocation } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { CreateAllowanceAllocationBodyDTO } from '../dtos/budget.dtos.js';

export abstract class IAllocationsController {
  public abstract candidates(): Promise<AllocationCandidate[]>;

  public abstract create(
    body: CreateAllowanceAllocationBodyDTO,
    context: RequestContext,
  ): Promise<AllowanceAllocation>;

  public abstract archive(id: string, context: RequestContext): Promise<void>;
}
