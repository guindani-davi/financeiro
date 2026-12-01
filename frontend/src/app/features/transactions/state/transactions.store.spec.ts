import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Account, AccountType } from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { FakeTransactionsApi, ME, MY_ACCOUNT } from '../../../testing/fake-transactions.api';
import { ITransactionsApi } from '../data/i.transactions.api';
import { TransactionsStore } from './transactions.store';

class GrowingAccountsApi extends FakeTransactionsApi {
  public accounts: Account[] = [MY_ACCOUNT];

  public override listAccounts(): Observable<Account[]> {
    return of([...this.accounts]);
  }
}

describe('TransactionsStore', () => {
  it('refresh() traz a conta criada em outra tela', async () => {
    const api = new GrowingAccountsApi();
    TestBed.configureTestingModule({
      providers: [TransactionsStore, { provide: ITransactionsApi, useValue: api }],
    });
    const store = TestBed.inject(TransactionsStore);
    const app = TestBed.inject(ApplicationRef);
    await app.whenStable();
    expect(store.accounts().map((account) => account.id)).toEqual([MY_ACCOUNT.id]);

    api.accounts = [
      ...api.accounts,
      new Account(
        'acc-new',
        ME.id,
        'inst-itau',
        AccountType.CHECKING,
        'Conta nova',
        0,
        '2026-12-01',
        0,
        null,
        '2026-12-01T12:00:00.000Z',
      ),
    ];
    store.refresh();
    await app.whenStable();

    expect(store.accounts().map((account) => account.id)).toContain('acc-new');
  });
});
