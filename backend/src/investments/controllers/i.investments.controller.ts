import type {
  InvestmentAccountDetail,
  InvestmentMovement,
  InvestmentSnapshot,
  InvestmentsOverview,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  CreateInvestmentMovementBodyDTO,
  SaveInvestmentSnapshotBodyDTO,
} from '../dtos/investment.dtos.js';

export abstract class IInvestmentsController {
  public abstract overview(): Promise<InvestmentsOverview>;

  public abstract detail(accountId: string): Promise<InvestmentAccountDetail>;

  public abstract saveSnapshot(
    accountId: string,
    body: SaveInvestmentSnapshotBodyDTO,
    context: RequestContext,
  ): Promise<InvestmentSnapshot>;

  public abstract deleteSnapshot(accountId: string, snapshotId: string): Promise<void>;

  public abstract createMovement(
    accountId: string,
    body: CreateInvestmentMovementBodyDTO,
    context: RequestContext,
  ): Promise<InvestmentMovement>;

  public abstract archiveMovement(
    accountId: string,
    movementId: string,
    context: RequestContext,
  ): Promise<void>;
}
