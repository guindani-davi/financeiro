import type {
  AllocationCandidate,
  AllowanceAllocation,
  CreateAllowanceAllocationBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Destinar a sobra da mesada a uma reserva por um aporte real (UC-37, G32). */
export abstract class IAllocationsService {
  /** Aportes dos últimos 60 dias em contas vinculadas a reservas, com o que ainda resta. */
  public abstract candidates(): Promise<AllocationCandidate[]>;

  /**
   * Só da própria mesada; no máximo o acumulado de quem destina e o que resta do aporte. Lança
   * `AllowanceAllocationInvalidException`.
   */
  public abstract create(
    body: CreateAllowanceAllocationBody,
    context: RequestContext,
  ): Promise<AllowanceAllocation>;

  /** Desfazer: o valor volta ao acumulado. Só quem destinou. */
  public abstract archive(id: string, context: RequestContext): Promise<void>;
}
