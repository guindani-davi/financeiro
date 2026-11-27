import type {
  ApplyCreditResponse,
  PersonReceivableDetail,
  ReceivablesSummary,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { CreateWriteOffBodyDTO, UndoWriteOffQueryDTO } from '../dtos/receivable.dtos.js';

export abstract class IReceivablesController {
  public abstract summary(): Promise<ReceivablesSummary>;

  public abstract detail(personId: string): Promise<PersonReceivableDetail>;

  public abstract createWriteOff(
    body: CreateWriteOffBodyDTO,
    context: RequestContext,
  ): Promise<PersonReceivableDetail>;

  public abstract undoWriteOff(
    id: string,
    query: UndoWriteOffQueryDTO,
    context: RequestContext,
  ): Promise<void>;

  public abstract applyCredit(
    personId: string,
    context: RequestContext,
  ): Promise<ApplyCreditResponse>;
}
