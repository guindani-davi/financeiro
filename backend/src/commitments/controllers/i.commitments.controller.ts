import type { Commitment } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { CreateCommitmentBodyDTO, UpdateCommitmentBodyDTO } from '../dtos/commitment.dtos.js';

export abstract class ICommitmentsController {
  public abstract list(context: RequestContext): Promise<Commitment[]>;

  public abstract create(
    body: CreateCommitmentBodyDTO,
    context: RequestContext,
  ): Promise<Commitment>;

  public abstract update(
    id: string,
    body: UpdateCommitmentBodyDTO,
    context: RequestContext,
  ): Promise<Commitment>;
}
