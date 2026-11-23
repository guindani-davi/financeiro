import {
  Account,
  AccountType,
  Category,
  CategoryKind,
  type CreateTransactionBody,
  type ListTransactionsQuery,
  type PaginatedResponse,
  SafeUser,
  Subcategory,
  Transaction,
  TransactionItem,
  TransactionType,
  type UpdateTransactionBody,
} from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { ITransactionsApi } from '../features/transactions/data/i.transactions.api';

const AT = '2026-11-22T12:00:00.000Z';

export const ME = new SafeUser('user-me', 'Davi', 'davi@example.com');
export const PARTNER = new SafeUser('user-partner', 'Josy', 'josy@example.com');

export const MY_ACCOUNT = new Account(
  'acc-mine',
  ME.id,
  'inst-itau',
  AccountType.CHECKING,
  'Conta Itaú',
  0,
  '2026-11-01',
  0,
  null,
  AT,
);
export const SHARED_ACCOUNT = new Account(
  'acc-shared',
  null,
  'inst-caixa',
  AccountType.CHECKING,
  'Conta casal',
  0,
  '2026-11-01',
  0,
  null,
  AT,
);
export const PARTNER_ACCOUNT = new Account(
  'acc-partner',
  PARTNER.id,
  'inst-itau',
  AccountType.CHECKING,
  'Conta Josy',
  0,
  '2026-11-01',
  0,
  null,
  AT,
);

const sub = (id: string, categoryId: string, name: string, isPrivate = false) =>
  new Subcategory(id, categoryId, name, isPrivate, false, 1, null, AT);

export const FOOD = new Category('cat-food', CategoryKind.EXPENSE, 'Alimentação', 1, null, AT, [
  sub('sub-market', 'cat-food', 'Mercado'),
  sub('sub-delivery', 'cat-food', 'Delivery'),
]);
export const ALLOWANCE = new Category('cat-allow', CategoryKind.EXPENSE, 'Mesada', 2, null, AT, [
  sub('sub-allowance', 'cat-allow', 'Mesada básica', true),
]);
export const SALARY = new Category('cat-salary', CategoryKind.INCOME, 'Salário', 1, null, AT, [
  sub('sub-salary', 'cat-salary', 'Salário Davi'),
]);

/** ITransactionsApi em memória: guarda o que foi enviado. */
export class FakeTransactionsApi extends ITransactionsApi {
  public readonly created: CreateTransactionBody[] = [];
  public readonly updated: UpdateTransactionBody[] = [];
  public readonly stored = new Map<string, Transaction>();

  public list(_query: ListTransactionsQuery): Observable<PaginatedResponse<Transaction>> {
    const items = [...this.stored.values()];
    return of({ items, total: items.length, page: 1, limit: 50, totalPages: 1 });
  }

  public get(id: string): Observable<Transaction> {
    return of(this.stored.get(id)!);
  }

  public create(body: CreateTransactionBody): Observable<Transaction> {
    this.created.push(body);
    const transaction = this.toTransaction(`tx-${this.created.length}`, body);
    this.stored.set(transaction.id, transaction);
    return of(transaction);
  }

  public update(id: string, body: UpdateTransactionBody): Observable<Transaction> {
    this.updated.push(body);
    return of(this.toTransaction(id, body));
  }

  public archive(): Observable<void> {
    return of(undefined);
  }

  public listAccounts(): Observable<Account[]> {
    return of([MY_ACCOUNT, SHARED_ACCOUNT, PARTNER_ACCOUNT]);
  }

  public listCategories(): Observable<Category[]> {
    return of([FOOD, ALLOWANCE, SALARY]);
  }

  public listUsers(): Observable<SafeUser[]> {
    return of([ME, PARTNER]);
  }

  private toTransaction(id: string, body: CreateTransactionBody): Transaction {
    const sign = body.type === TransactionType.EXPENSE ? -1 : 1;
    return new Transaction(
      id,
      body.accountId,
      body.type,
      body.transactionDate,
      body.referenceMonth,
      sign * body.amountCents,
      body.description,
      body.description,
      null,
      body.items.map(
        (item, index) =>
          new TransactionItem(`item-${index}`, item.subcategoryId, item.amountCents, null, false),
      ),
      AT,
    );
  }
}
