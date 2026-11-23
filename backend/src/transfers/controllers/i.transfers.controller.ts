import type { Transfer } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  ArchiveTransferQueryDTO,
  CreateTransferBodyDTO,
  UpdateTransferBodyDTO,
} from '../dtos/transfer.dtos.js';

export abstract class ITransfersController {
  public abstract getById(id: string): Promise<Transfer>;

  public abstract create(body: CreateTransferBodyDTO, context: RequestContext): Promise<Transfer>;

  public abstract update(
    id: string,
    body: UpdateTransferBodyDTO,
    context: RequestContext,
  ): Promise<Transfer>;

  public abstract archive(
    id: string,
    query: ArchiveTransferQueryDTO,
    context: RequestContext,
  ): Promise<void>;
}
