import type {
  BackfillAccountBody,
  BackfillAccountResult,
  CreateConnectionBody,
  OpenFinanceConnection,
  PluggyCredentialsStatus,
  ProviderAccount,
  SaveConnectionLinksBody,
  SavePluggyCredentialsBody,
  SyncRunSummary,
  UpdateConnectionBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';

/** Rotas /api/open-finance. */
export abstract class IOpenFinanceApi {
  public abstract getCredentials(): Observable<PluggyCredentialsStatus>;

  public abstract saveCredentials(
    body: SavePluggyCredentialsBody,
  ): Observable<PluggyCredentialsStatus>;

  public abstract listConnections(): Observable<OpenFinanceConnection[]>;

  public abstract createConnection(body: CreateConnectionBody): Observable<OpenFinanceConnection>;

  public abstract updateConnection(
    id: OpenFinanceConnection['id'],
    body: UpdateConnectionBody,
  ): Observable<OpenFinanceConnection>;

  public abstract listProviderAccounts(
    id: OpenFinanceConnection['id'],
  ): Observable<ProviderAccount[]>;

  public abstract sync(id: OpenFinanceConnection['id']): Observable<SyncRunSummary>;

  /** Recuar o início da importação de uma conta vinculada. */
  public abstract backfill(
    accountId: string,
    body: BackfillAccountBody,
  ): Observable<BackfillAccountResult>;

  public abstract saveLinks(
    id: OpenFinanceConnection['id'],
    body: SaveConnectionLinksBody,
  ): Observable<ProviderAccount[]>;
}
