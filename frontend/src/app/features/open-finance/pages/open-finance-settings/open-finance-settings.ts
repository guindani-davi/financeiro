import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import {
  ConnectionStatus,
  SyncStatus,
  DomainExceptionCode,
  type OpenFinanceConnection,
  type ProviderAccount,
  type ProviderAccountLink,
} from '@financeiro/shared';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { SettingsNav } from '../../../../layout/settings-nav/settings-nav';
import { ACCOUNT_TYPE_LABELS } from '../../../accounts/account-labels';
import { OpenFinanceStore } from '../../state/open-finance.store';

/** Escolha para cada conta do banco: não importar, criar conta nova ou ligar a uma existente. */
const SKIP = '';
const CREATE = 'new';

interface LinkDraft {
  readonly provider: ProviderAccount;
  choice: string;
  nickname: string;
}

interface LinkPanel {
  readonly connectionId: string;
  readonly drafts: LinkDraft[];
}

const STATUS_LABELS: Readonly<Record<ConnectionStatus, string>> = {
  [ConnectionStatus.ACTIVE]: 'Ativa',
  [ConnectionStatus.ERROR]: 'Com erro',
  [ConnectionStatus.EXPIRED]: 'Consentimento vencido',
};

/** Configurações › Open Finance: credenciais do Meu Pluggy, conexões e vínculo de contas. */
/** `AAAA-MM-DD` → `DD/MM/AAAA`. */
function formatDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

@Component({
  selector: 'app-open-finance-settings',
  imports: [SettingsNav, MoneyPipe, DatePipe],
  templateUrl: './open-finance-settings.html',
})
export class OpenFinanceSettings {
  protected readonly store = inject(OpenFinanceStore);
  protected readonly typeLabels = ACCOUNT_TYPE_LABELS;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly Status = ConnectionStatus;
  protected readonly SyncStatus = SyncStatus;
  protected readonly syncingId = signal<string | null>(null);
  protected readonly SKIP = SKIP;
  protected readonly CREATE = CREATE;

  protected readonly editingCredentials = signal(false);
  protected readonly clientId = signal('');
  protected readonly clientSecret = signal('');

  protected readonly newItemId = signal('');
  protected readonly newInstitutionId = signal('');

  protected readonly renewingId = signal<string | null>(null);
  protected readonly renewItemId = signal('');

  protected readonly panel = signal<LinkPanel | null>(null);
  /** Recuar a importação: a conta e o primeiro dia escolhidos, por conexão. */
  protected readonly backfillAccount = signal<Record<string, string>>({});
  protected readonly backfillFrom = signal<Record<string, string>>({});
  protected readonly loadingPanelId = signal<string | null>(null);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected startEditCredentials(): void {
    this.clientId.set(this.store.credentials()?.clientId ?? '');
    this.clientSecret.set('');
    this.editingCredentials.set(true);
  }

  protected saveCredentials(): Promise<void> {
    const clientId = this.clientId().trim();
    const clientSecret = this.clientSecret().trim();
    if (!clientId || !clientSecret) return Promise.resolve();
    return this.run(async () => {
      await this.store.saveCredentials(clientId, clientSecret);
      this.clientSecret.set('');
      this.editingCredentials.set(false);
      this.notice.set('Credenciais testadas no Pluggy e salvas.');
    });
  }

  protected addConnection(): Promise<void> {
    const itemId = this.newItemId().trim();
    const institutionId = this.newInstitutionId();
    if (!itemId || !institutionId) return Promise.resolve();
    return this.run(async () => {
      await this.store.createConnection(itemId, institutionId);
      this.newItemId.set('');
      this.newInstitutionId.set('');
      this.notice.set('Banco conectado. Agora escolha quais contas importar.');
    });
  }

  protected startRenew(connection: OpenFinanceConnection): void {
    this.renewItemId.set('');
    this.renewingId.set(connection.id);
  }

  protected renew(connection: OpenFinanceConnection): Promise<void> {
    const itemId = this.renewItemId().trim();
    if (!itemId) return Promise.resolve();
    return this.run(async () => {
      await this.store.renewConnection(connection, itemId);
      this.renewingId.set(null);
      this.notice.set('Conexão atualizada.');
    });
  }

  protected async sync(connection: OpenFinanceConnection): Promise<void> {
    this.syncingId.set(connection.id);
    await this.run(async () => {
      const result = await this.store.sync(connection);
      if (result.status === SyncStatus.SUCCESS) {
        this.notice.set(`Sincronizado: ${this.countsText(result)}.`);
      }
    });
    this.syncingId.set(null);
  }

  /** "3 novas, 1 atualizada, 0 canceladas". */
  protected backfillAccountOf(connection: OpenFinanceConnection): string {
    return (
      this.backfillAccount()[connection.id] ?? this.store.linkedAccounts(connection)[0]?.id ?? ''
    );
  }

  protected backfillAccountOpening(connection: OpenFinanceConnection): string | null {
    const id = this.backfillAccountOf(connection);
    return (
      this.store.linkedAccounts(connection).find((account) => account.id === id)
        ?.openingBalanceDate ?? null
    );
  }

  protected setBackfill(
    connection: OpenFinanceConnection,
    field: 'account' | 'from',
    value: string,
  ): void {
    const target = field === 'account' ? this.backfillAccount : this.backfillFrom;
    target.update((current) => ({ ...current, [connection.id]: value }));
  }

  /** Traz do banco o que ficou antes do saldo inicial (o saldo de hoje não muda). */
  protected async backfill(connection: OpenFinanceConnection): Promise<void> {
    const accountId = this.backfillAccountOf(connection);
    const fromDate = this.backfillFrom()[connection.id] ?? '';
    if (!accountId || !fromDate) return;
    await this.run(async () => {
      const result = await this.store.backfill(accountId, fromDate);
      this.notice.set(
        `${result.inserted} lançamento(s) importado(s) desde ${formatDate(fromDate)}; ` +
          `o saldo inicial passou para ${formatDate(result.openingBalanceDate)}. ` +
          'Eles estão em A revisar.',
      );
    });
  }

  protected countsText(run: { inserted: number; updated: number; canceled: number }): string {
    const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    return [
      plural(run.inserted, 'nova', 'novas'),
      plural(run.updated, 'atualizada', 'atualizadas'),
      plural(run.canceled, 'cancelada', 'canceladas'),
    ].join(', ');
  }

  protected disconnect(connection: OpenFinanceConnection): Promise<void> {
    const name = this.store.institutionName(connection.institutionId);
    if (
      !window.confirm(
        `Desconectar ${name}? As contas vinculadas voltam a ser manuais; os lançamentos já importados continuam.`,
      )
    ) {
      return Promise.resolve();
    }
    return this.run(async () => {
      await this.store.disconnect(connection);
      if (this.panel()?.connectionId === connection.id) this.panel.set(null);
    });
  }

  protected async togglePanel(connection: OpenFinanceConnection): Promise<void> {
    if (this.panel()?.connectionId === connection.id) {
      this.panel.set(null);
      return;
    }
    this.loadingPanelId.set(connection.id);
    await this.run(async () => {
      const providers = await this.store.providerAccounts(connection);
      this.panel.set({ connectionId: connection.id, drafts: this.draftsOf(connection, providers) });
    });
    this.loadingPanelId.set(null);
  }

  protected setChoice(draft: LinkDraft, value: string): void {
    draft.choice = value;
    this.panel.update((panel) => (panel ? { ...panel } : panel));
  }

  protected setNickname(draft: LinkDraft, value: string): void {
    draft.nickname = value;
  }

  protected saveLinks(connection: OpenFinanceConnection): Promise<void> {
    const panel = this.panel();
    if (!panel) return Promise.resolve();
    const links: ProviderAccountLink[] = panel.drafts.flatMap((draft): ProviderAccountLink[] => {
      if (draft.choice === CREATE) {
        const nickname = draft.nickname.trim();
        return nickname
          ? [{ externalId: draft.provider.externalId, createNickname: nickname }]
          : [];
      }
      return draft.choice === SKIP
        ? []
        : [{ externalId: draft.provider.externalId, accountId: draft.choice }];
    });
    return this.run(async () => {
      const providers = await this.store.saveLinks(connection, links);
      this.panel.set({ connectionId: connection.id, drafts: this.draftsOf(connection, providers) });
      this.notice.set('Vínculos salvos. A importação dos lançamentos chega na próxima etapa.');
    });
  }

  protected linkableAccounts(connection: OpenFinanceConnection, provider: ProviderAccount) {
    return this.store.linkableAccounts(connection, provider);
  }

  private draftsOf(connection: OpenFinanceConnection, providers: ProviderAccount[]): LinkDraft[] {
    const institution = this.store.institutionName(connection.institutionId);
    return providers.map((provider) => ({
      provider,
      choice: provider.linkedAccountId ?? SKIP,
      nickname: `${institution} ${provider.name}`.slice(0, 40),
    }));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        this.store.reload();
      }
    } finally {
      this.busy.set(false);
    }
  }
}
