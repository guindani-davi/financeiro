import type { Account } from '@financeiro/shared';
import type { AccountChanges, NewAccountData, ProviderLink } from '../mappers/account.mapper.js';

export abstract class IAccountsRepository {
  /** Todas as contas, ativas e arquivadas, com o saldo atual. */
  public abstract list(): Promise<Account[]>;

  public abstract findById(id: Account['id']): Promise<Account | null>;

  public abstract create(data: NewAccountData, actorId: string): Promise<Account>;

  /** Contas ativas ligadas a uma conexão, com o id externo de cada uma. */
  public abstract listProviderLinks(
    connectionId: string,
  ): Promise<{ accountId: string; externalId: string }[]>;

  /** Liga (ou, com `null`, desliga) a conta de uma conta do Pluggy. */
  public abstract setProviderLink(
    id: Account['id'],
    link: ProviderLink | null,
    actorId: string,
  ): Promise<Account>;

  /** Data (`AAAA-MM-DD`) do lançamento ativo mais antigo da conta; `null` se não houver. */
  public abstract earliestTransactionDate(id: Account['id']): Promise<string | null>;

  /**
   * Aplica as mudanças só se a conta ainda tiver `expectedUpdatedAt`.
   * `null` = não existe ou foi alterada por outra pessoa (o service decide qual).
   */
  public abstract update(
    id: Account['id'],
    changes: AccountChanges,
    expectedUpdatedAt: Account['updatedAt'],
    actorId: string,
  ): Promise<Account | null>;
}
