import { computed, inject, Injectable } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type {
  Account,
  BackfillAccountResult,
  OpenFinanceConnection,
  ProviderAccount,
  ProviderAccountLink,
  SyncRunSummary,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../../../core/session/session.store';
import { IAccountsApi } from '../../accounts/data/i.accounts.api';
import { IOpenFinanceApi } from '../data/i.open-finance.api';

/** Estado de Configurações › Open Finance: credenciais, conexões e contas do usuário. */
@Injectable()
export class OpenFinanceStore {
  private readonly api = inject(IOpenFinanceApi);
  private readonly accountsApi = inject(IAccountsApi);
  private readonly session = inject(SessionStore);

  private readonly credentialsResource = rxResource({ stream: () => this.api.getCredentials() });
  private readonly connectionsResource = rxResource({ stream: () => this.api.listConnections() });
  private readonly institutionsResource = rxResource({
    stream: () => this.accountsApi.listInstitutions(),
  });
  private readonly accountsResource = rxResource({ stream: () => this.accountsApi.listAccounts() });

  public readonly credentials = this.credentialsResource.value;
  public readonly connections = computed(() => this.connectionsResource.value() ?? []);
  public readonly isLoading = computed(
    () => this.credentialsResource.isLoading() || this.connectionsResource.isLoading(),
  );
  public readonly loadError = computed(
    () => this.credentialsResource.error() ?? this.connectionsResource.error(),
  );

  public readonly activeInstitutions = computed(() =>
    (this.institutionsResource.value() ?? []).filter((institution) => institution.isActive()),
  );

  /** Só as contas ativas do próprio usuário podem receber dados do banco (G9). */
  public readonly ownAccounts = computed(() => {
    const userId = this.session.currentUser()?.id;
    return (this.accountsResource.value() ?? []).filter(
      (account) => account.ownerId === userId && account.isActive(),
    );
  });

  public institutionName(id: string): string {
    return (
      (this.institutionsResource.value() ?? []).find((institution) => institution.id === id)
        ?.name ?? '—'
    );
  }

  /** Contas do app que podem receber esta conta do banco: mesmo tipo e livres. */
  public linkableAccounts(connection: OpenFinanceConnection, provider: ProviderAccount): Account[] {
    return this.ownAccounts().filter(
      (account) =>
        account.type === provider.suggestedType &&
        (account.connectionId === null || account.connectionId === connection.id),
    );
  }

  public async saveCredentials(clientId: string, clientSecret: string): Promise<void> {
    const status = await firstValueFrom(this.api.saveCredentials({ clientId, clientSecret }));
    this.credentialsResource.set(status);
  }

  public async createConnection(externalItemId: string, institutionId: string): Promise<void> {
    await firstValueFrom(this.api.createConnection({ externalItemId, institutionId }));
    this.connectionsResource.reload();
  }

  public async renewConnection(
    connection: OpenFinanceConnection,
    externalItemId: string,
  ): Promise<void> {
    await firstValueFrom(
      this.api.updateConnection(connection.id, {
        externalItemId,
        updatedAt: connection.updatedAt,
      }),
    );
    this.connectionsResource.reload();
  }

  /** Sincroniza agora; o resultado também fica na conexão (`lastRun`). */
  public async sync(connection: OpenFinanceConnection): Promise<SyncRunSummary> {
    const run = await firstValueFrom(this.api.sync(connection.id));
    this.connectionsResource.reload();
    this.accountsResource.reload();
    return run;
  }

  /** Contas do app ligadas a esta conexão. */
  public linkedAccounts(connection: OpenFinanceConnection): Account[] {
    return this.ownAccounts().filter((account) => account.connectionId === connection.id);
  }

  /** Recua o início da importação; recarrega as contas e as conexões. */
  public async backfill(accountId: string, fromDate: string): Promise<BackfillAccountResult> {
    const result = await firstValueFrom(this.api.backfill(accountId, { fromDate }));
    this.reload();
    return result;
  }

  public accountNickname(id: string): string {
    return (
      (this.accountsResource.value() ?? []).find((account) => account.id === id)?.nickname ??
      'Conta'
    );
  }

  public async disconnect(connection: OpenFinanceConnection): Promise<void> {
    await firstValueFrom(
      this.api.updateConnection(connection.id, { archived: true, updatedAt: connection.updatedAt }),
    );
    this.connectionsResource.reload();
    this.accountsResource.reload();
  }

  public providerAccounts(connection: OpenFinanceConnection): Promise<ProviderAccount[]> {
    return firstValueFrom(this.api.listProviderAccounts(connection.id));
  }

  public async saveLinks(
    connection: OpenFinanceConnection,
    links: ProviderAccountLink[],
  ): Promise<ProviderAccount[]> {
    const result = await firstValueFrom(this.api.saveLinks(connection.id, { links }));
    this.accountsResource.reload();
    return result;
  }

  public reload(): void {
    this.credentialsResource.reload();
    this.connectionsResource.reload();
    this.accountsResource.reload();
  }
}
