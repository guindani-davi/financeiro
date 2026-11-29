import type {
  BackfillAccountResult,
  OpenFinanceConnection,
  PluggyCredentialsStatus,
  ProviderAccount,
  SyncRunSummary,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  BackfillAccountBodyDTO,
  CreateConnectionBodyDTO,
  SaveConnectionLinksBodyDTO,
  SavePluggyCredentialsBodyDTO,
  UpdateConnectionBodyDTO,
} from '../dtos/open-finance.dtos.js';

export abstract class IOpenFinanceController {
  public abstract getCredentials(context: RequestContext): Promise<PluggyCredentialsStatus>;

  public abstract saveCredentials(
    body: SavePluggyCredentialsBodyDTO,
    context: RequestContext,
  ): Promise<PluggyCredentialsStatus>;

  public abstract listConnections(context: RequestContext): Promise<OpenFinanceConnection[]>;

  public abstract createConnection(
    body: CreateConnectionBodyDTO,
    context: RequestContext,
  ): Promise<OpenFinanceConnection>;

  public abstract updateConnection(
    id: string,
    body: UpdateConnectionBodyDTO,
    context: RequestContext,
  ): Promise<OpenFinanceConnection>;

  public abstract listProviderAccounts(
    id: string,
    context: RequestContext,
  ): Promise<ProviderAccount[]>;

  public abstract sync(id: string, context: RequestContext): Promise<SyncRunSummary>;

  public abstract backfill(
    id: string,
    body: BackfillAccountBodyDTO,
    context: RequestContext,
  ): Promise<BackfillAccountResult>;

  public abstract saveLinks(
    id: string,
    body: SaveConnectionLinksBodyDTO,
    context: RequestContext,
  ): Promise<ProviderAccount[]>;
}
