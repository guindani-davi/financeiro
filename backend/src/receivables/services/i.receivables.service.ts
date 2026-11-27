import type {
  CreateWriteOffBody,
  PersonReceivableDetail,
  ReceivablesSummary,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Valores a receber (UC-44) e baixas (UC-43). Do casal: os dois veem e alteram (G21). */
export abstract class IReceivablesService {
  public abstract summary(): Promise<ReceivablesSummary>;

  public abstract detail(personId: string): Promise<PersonReceivableDetail>;

  public abstract createWriteOff(
    body: CreateWriteOffBody,
    context: RequestContext,
  ): Promise<PersonReceivableDetail>;

  public abstract undoWriteOff(
    id: string,
    updatedAt: string,
    context: RequestContext,
  ): Promise<void>;

  /** Usa o crédito da pessoa para quitar as partes em aberto; devolve o total aplicado. */
  public abstract applyCredit(personId: string, context: RequestContext): Promise<number>;
}
