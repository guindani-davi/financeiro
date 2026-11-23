import type { Account, CreateAccountBody, UpdateAccountBody } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { NewAccountData, ProviderLink } from '../mappers/account.mapper.js';

export abstract class IAccountsService {
  public abstract list(): Promise<Account[]>;

  /** Lança `EntityNotFoundException`. */
  public abstract getById(id: Account['id']): Promise<Account>;

  public abstract create(body: CreateAccountBody, context: RequestContext): Promise<Account>;

  /** Conta nova já vinculada a uma conta do Pluggy (Open Finance, UC-20). Sem regras de UI. */
  public abstract createLinked(
    data: Omit<NewAccountData, 'id'>,
    context: RequestContext,
  ): Promise<Account>;

  /** Contas ativas ligadas a uma conexão do Open Finance. */
  public abstract listProviderLinks(
    connectionId: string,
  ): Promise<{ accountId: string; externalId: string }[]>;

  /** Liga ou desliga a conta de uma conta do Pluggy. As regras de vínculo ficam no Open Finance. */
  public abstract setProviderLink(
    id: Account['id'],
    link: ProviderLink | null,
    context: RequestContext,
  ): Promise<Account>;

  public abstract update(
    id: Account['id'],
    body: UpdateAccountBody,
    context: RequestContext,
  ): Promise<Account>;
}
