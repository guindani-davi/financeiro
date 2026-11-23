import type {
  Account,
  Category,
  CreateTransactionBody,
  CreateTransferBody,
  ListTransactionsQuery,
  PaginatedResponse,
  SafeUser,
  Transaction,
  Transfer,
  UpdateTransactionBody,
  UpdateTransferBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';

/** Rotas usadas pela feature de lançamentos: /transactions e os dados de apoio. */
export abstract class ITransactionsApi {
  public abstract list(query: ListTransactionsQuery): Observable<PaginatedResponse<Transaction>>;

  public abstract get(id: Transaction['id']): Observable<Transaction>;

  public abstract create(body: CreateTransactionBody): Observable<Transaction>;

  public abstract update(
    id: Transaction['id'],
    body: UpdateTransactionBody,
  ): Observable<Transaction>;

  public abstract archive(
    id: Transaction['id'],
    updatedAt: Transaction['updatedAt'],
  ): Observable<void>;

  public abstract getTransfer(id: Transfer['id']): Observable<Transfer>;

  public abstract createTransfer(body: CreateTransferBody): Observable<Transfer>;

  public abstract updateTransfer(
    id: Transfer['id'],
    body: UpdateTransferBody,
  ): Observable<Transfer>;

  public abstract archiveTransfer(
    id: Transfer['id'],
    updatedAt: Transfer['updatedAt'],
  ): Observable<void>;

  public abstract listAccounts(): Observable<Account[]>;

  public abstract listCategories(): Observable<Category[]>;

  public abstract listUsers(): Observable<SafeUser[]>;
}
