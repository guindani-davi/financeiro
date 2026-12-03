import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  type Account,
  AccountType,
  type CreateAccountBody,
  type Institution,
  type SafeUser,
  type UpdateAccountBody,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { IAccountsApi } from '../data/i.accounts.api';

/** As contas de um tipo dentro do grupo de um dono. */
export interface AccountTypeGroup {
  readonly type: AccountType;
  readonly accounts: readonly Account[];
  /** Soma dos saldos das contas ativas do tipo, em centavos. */
  readonly activeBalanceCents: number;
}

/** Ordem dos tipos na página (a mesma do campo "Tipo" do formulário). */
const TYPE_ORDER: readonly AccountType[] = Object.values(AccountType);

function activeBalance(accounts: readonly Account[]): number {
  return accounts
    .filter((account) => account.isActive())
    .reduce((sum, account) => sum + account.balanceCents, 0);
}

export interface AccountGroup {
  /** `null` = contas do casal. */
  readonly ownerId: string | null;
  readonly title: string;
  readonly accounts: readonly Account[];
  /** As mesmas contas, separadas por tipo; só os tipos que o dono tem. */
  readonly types: readonly AccountTypeGroup[];
  /** Soma dos saldos das contas ativas do grupo, em centavos. */
  readonly activeBalanceCents: number;
}

/** Estado da feature de contas: contas, instituições e possíveis donos. */
@Injectable()
export class AccountsStore {
  private readonly api = inject(IAccountsApi);

  private readonly accountsResource = rxResource({ stream: () => this.api.listAccounts() });
  private readonly institutionsResource = rxResource({
    stream: () => this.api.listInstitutions(),
  });
  private readonly ownersResource = rxResource({ stream: () => this.api.listOwners() });
  private readonly includeArchived = signal(false);

  public readonly accounts = computed(() => this.accountsResource.value() ?? []);
  public readonly institutions = computed(() => this.institutionsResource.value() ?? []);
  public readonly activeInstitutions = computed(() =>
    this.institutions().filter((institution) => institution.isActive()),
  );
  public readonly owners = computed(() => this.ownersResource.value() ?? []);
  public readonly showingArchived = this.includeArchived.asReadonly();
  public readonly isLoading = computed(
    () =>
      this.accountsResource.isLoading() ||
      this.institutionsResource.isLoading() ||
      this.ownersResource.isLoading(),
  );
  public readonly loadError = computed(
    () =>
      this.accountsResource.error() ??
      this.institutionsResource.error() ??
      this.ownersResource.error(),
  );

  /** Um grupo por dono (na ordem dos usuários) e o do casal por último; vazios somem. */
  public readonly groups = computed<AccountGroup[]>(() => {
    const visible = this.accounts().filter(
      (account) => this.includeArchived() || account.isActive(),
    );
    const owners: (SafeUser | null)[] = [...this.owners(), null];
    return owners
      .map((owner) => {
        const accounts = visible
          .filter((account) => account.ownerId === (owner?.id ?? null))
          .sort(
            (a, b) =>
              Number(!a.isActive()) - Number(!b.isActive()) ||
              a.nickname.localeCompare(b.nickname, 'pt-BR'),
          );
        return {
          ownerId: owner?.id ?? null,
          title: owner?.name ?? 'Casal',
          accounts,
          types: TYPE_ORDER.map((type) => {
            const ofType = accounts.filter((account) => account.type === type);
            return { type, accounts: ofType, activeBalanceCents: activeBalance(ofType) };
          }).filter((group) => group.accounts.length > 0),
          activeBalanceCents: activeBalance(accounts),
        };
      })
      .filter((group) => group.accounts.length > 0);
  });

  public institutionName(id: Institution['id']): string {
    return this.institutions().find((institution) => institution.id === id)?.name ?? '—';
  }

  public findAccount(id: Account['id']): Account | undefined {
    return this.accounts().find((account) => account.id === id);
  }

  public showArchived(value: boolean): void {
    this.includeArchived.set(value);
  }

  public async createAccount(body: CreateAccountBody): Promise<Account> {
    const account = await firstValueFrom(this.api.createAccount(body));
    this.accountsResource.reload();
    return account;
  }

  public async updateAccount(id: Account['id'], body: UpdateAccountBody): Promise<Account> {
    const account = await firstValueFrom(this.api.updateAccount(id, body));
    this.accountsResource.reload();
    return account;
  }

  public async createInstitution(name: string): Promise<Institution> {
    const institution = await firstValueFrom(this.api.createInstitution({ name }));
    this.institutionsResource.reload();
    return institution;
  }

  public async renameInstitution(institution: Institution, name: string): Promise<void> {
    await firstValueFrom(
      this.api.updateInstitution(institution.id, { name, updatedAt: institution.updatedAt }),
    );
    this.institutionsResource.reload();
  }

  public async setInstitutionArchived(institution: Institution, archived: boolean): Promise<void> {
    await firstValueFrom(
      this.api.updateInstitution(institution.id, { archived, updatedAt: institution.updatedAt }),
    );
    this.institutionsResource.reload();
  }

  /** Recarrega tudo (ex.: depois de um conflito com a edição do outro usuário). */
  /** Busca de novo tudo o que o store mostra (ao entrar na tela; veja `refreshOnEnter`). */
  public refresh(): void {
    this.accountsResource.reload();
    this.institutionsResource.reload();
    this.ownersResource.reload();
  }
}
