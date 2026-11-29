import { inject, Injectable } from '@angular/core';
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
import { ApiClient } from '../../../../core/http/api-client';
import { IOpenFinanceApi } from '../i.open-finance.api';

@Injectable()
export class OpenFinanceHttpApi extends IOpenFinanceApi {
  private readonly api = inject(ApiClient);

  public getCredentials(): Observable<PluggyCredentialsStatus> {
    return this.api.get<PluggyCredentialsStatus>('/open-finance/credentials');
  }

  public saveCredentials(body: SavePluggyCredentialsBody): Observable<PluggyCredentialsStatus> {
    return this.api.put<PluggyCredentialsStatus>('/open-finance/credentials', body);
  }

  public listConnections(): Observable<OpenFinanceConnection[]> {
    return this.api.get<OpenFinanceConnection[]>('/open-finance/connections');
  }

  public createConnection(body: CreateConnectionBody): Observable<OpenFinanceConnection> {
    return this.api.post<OpenFinanceConnection>('/open-finance/connections', body);
  }

  public updateConnection(
    id: OpenFinanceConnection['id'],
    body: UpdateConnectionBody,
  ): Observable<OpenFinanceConnection> {
    return this.api.patch<OpenFinanceConnection>(`/open-finance/connections/${id}`, body);
  }

  public listProviderAccounts(id: OpenFinanceConnection['id']): Observable<ProviderAccount[]> {
    return this.api.get<ProviderAccount[]>(`/open-finance/connections/${id}/provider-accounts`);
  }

  public sync(id: OpenFinanceConnection['id']): Observable<SyncRunSummary> {
    return this.api.post<SyncRunSummary>(`/open-finance/connections/${id}/sync`);
  }

  public saveLinks(
    id: OpenFinanceConnection['id'],
    body: SaveConnectionLinksBody,
  ): Observable<ProviderAccount[]> {
    return this.api.put<ProviderAccount[]>(`/open-finance/connections/${id}/links`, body);
  }

  public backfill(accountId: string, body: BackfillAccountBody): Observable<BackfillAccountResult> {
    return this.api.post<BackfillAccountResult>(
      `/open-finance/accounts/${accountId}/backfill`,
      body,
    );
  }
}
