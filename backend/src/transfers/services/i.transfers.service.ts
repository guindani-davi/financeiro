import type { CreateTransferBody, Transfer, UpdateTransferBody } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Transferências entre contas (UC-14). Qualquer um dos dois registra, edita ou exclui (G1). */
export abstract class ITransfersService {
  /** Lança `EntityNotFoundException`. */
  public abstract getById(id: Transfer['id']): Promise<Transfer>;

  public abstract create(body: CreateTransferBody, context: RequestContext): Promise<Transfer>;

  public abstract update(
    id: Transfer['id'],
    body: UpdateTransferBody,
    context: RequestContext,
  ): Promise<Transfer>;

  public abstract archive(
    id: Transfer['id'],
    updatedAt: Transfer['updatedAt'],
    context: RequestContext,
  ): Promise<void>;
}
