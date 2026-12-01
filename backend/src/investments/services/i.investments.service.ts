import type {
  CreateInvestmentMovementBody,
  InvestmentAccountDetail,
  InvestmentMovement,
  InvestmentSnapshot,
  InvestmentsOverview,
  SaveInvestmentSnapshotBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/**
 * Investimentos manuais (UC-50 a UC-52): uma conta `investment` por caixinha, retratos de saldo e
 * movimentos. Os dois veem e registram (como nas transferências, G1).
 */
export abstract class IInvestmentsService {
  /** Saldos e os últimos 12 meses de todas as contas de investimento ativas. */
  public abstract overview(): Promise<InvestmentsOverview>;

  /** Caixinhas ativas sem retrato no mês (`AAAA-MM-01`), para o aviso do fim do mês (UC-64). */
  public abstract missingSnapshots(
    month: string,
  ): Promise<{ accountId: string; accountName: string; ownerId: string | null }[]>;

  /** Lança `ValidationFailedException` se a conta não é de investimento. */
  public abstract detail(accountId: string): Promise<InvestmentAccountDetail>;

  /** Retrato do dia (UC-51); de novo no mesmo dia substitui. */
  public abstract saveSnapshot(
    accountId: string,
    body: SaveInvestmentSnapshotBody,
    context: RequestContext,
  ): Promise<InvestmentSnapshot>;

  public abstract deleteSnapshot(accountId: string, snapshotId: string): Promise<void>;

  /** Aporte e resgate lançam também as pontas na conta corrente e na caixinha (UC-50). */
  public abstract createMovement(
    accountId: string,
    body: CreateInvestmentMovementBody,
    context: RequestContext,
  ): Promise<InvestmentMovement>;

  /** Excluir = arquivar o movimento e as pontas. */
  public abstract archiveMovement(
    accountId: string,
    movementId: string,
    context: RequestContext,
  ): Promise<void>;
}
