import type { Account } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { CreateAccountBodyDTO, UpdateAccountBodyDTO } from '../dtos/account.dtos.js';

export abstract class IAccountsController {
  public abstract list(): Promise<Account[]>;

  public abstract getById(id: string): Promise<Account>;

  public abstract create(body: CreateAccountBodyDTO, context: RequestContext): Promise<Account>;

  public abstract update(
    id: string,
    body: UpdateAccountBodyDTO,
    context: RequestContext,
  ): Promise<Account>;
}
