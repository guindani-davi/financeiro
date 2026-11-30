import type {
  AddReserveLinkBody,
  CreateReserveBody,
  EndReserveLinkBody,
  ReserveProgress,
  ReserveSummary,
  UpdateReserveBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/**
 * Reservas (UC-53, UC-54): cadastro, vínculos com contas de investimento (com vigência), saldo,
 * progresso e projeção. Os dois veem e editam.
 */
export abstract class IReservesService {
  /** Ativas e arquivadas, com saldo, vínculos, meses e projeção. */
  public abstract list(): Promise<ReserveSummary[]>;

  public abstract create(body: CreateReserveBody, context: RequestContext): Promise<ReserveSummary>;

  public abstract update(
    id: string,
    body: UpdateReserveBody,
    context: RequestContext,
  ): Promise<ReserveSummary>;

  public abstract addLink(
    reserveId: string,
    body: AddReserveLinkBody,
    context: RequestContext,
  ): Promise<ReserveSummary>;

  /** Encerra o vínculo em `validTo`; no próprio dia em que começa (ou antes), remove. */
  public abstract endLink(
    reserveId: string,
    linkId: string,
    body: EndReserveLinkBody,
    context: RequestContext,
  ): Promise<ReserveSummary>;

  /** Reservas ativas com saldo e % do alvo, para o Início. */
  public abstract progress(): Promise<ReserveProgress[]>;

  /** Ids das reservas vinculadas a cada conta num dia (para a destinação da mesada, UC-37). */
  public abstract reservesOfAccountsAt(date: string): Promise<Map<string, string[]>>;

  /** Nome de cada reserva (ativas e arquivadas). */
  public abstract names(): Promise<Map<string, string>>;
}
