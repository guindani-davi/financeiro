import type { Account, CreateAccountBody, UpdateAccountBody } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

export abstract class IAccountsService {
  public abstract list(): Promise<Account[]>;

  /** Lança `EntityNotFoundException`. */
  public abstract getById(id: Account['id']): Promise<Account>;

  public abstract create(body: CreateAccountBody, context: RequestContext): Promise<Account>;

  public abstract update(
    id: Account['id'],
    body: UpdateAccountBody,
    context: RequestContext,
  ): Promise<Account>;
}
