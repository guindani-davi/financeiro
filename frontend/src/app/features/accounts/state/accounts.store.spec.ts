import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AccountType } from '@financeiro/shared';
import { DAVI, FakeAccountsApi, ITAU, JOSY } from '../../../testing/fake-accounts.api';
import { IAccountsApi } from '../data/i.accounts.api';
import { AccountsStore } from './accounts.store';

describe('AccountsStore', () => {
  let api: FakeAccountsApi;
  let store: AccountsStore;

  async function createAccount(ownerId: string | null, nickname: string, cents: number) {
    return store.createAccount({
      ownerId,
      institutionId: ITAU.id,
      type: AccountType.CHECKING,
      nickname,
      openingBalanceCents: cents,
      openingBalanceDate: '2026-11-01',
    });
  }

  beforeEach(async () => {
    api = new FakeAccountsApi();
    TestBed.configureTestingModule({
      providers: [AccountsStore, { provide: IAccountsApi, useValue: api }],
    });
    store = TestBed.inject(AccountsStore);
    await TestBed.inject(ApplicationRef).whenStable();
  });

  it('agrupa por dono na ordem dos usuários, casal por último, com o total das ativas', async () => {
    await createAccount(null, 'Apartamento', -30_000_000);
    await createAccount(JOSY.id, 'Conta Itaú', 50_000);
    await createAccount(DAVI.id, 'Nubank', 10_000);
    const archived = await createAccount(DAVI.id, 'Antiga', 99_999);
    await store.updateAccount(archived.id, { archived: true, updatedAt: archived.updatedAt });
    await TestBed.inject(ApplicationRef).whenStable();

    const groups = store.groups();
    expect(groups.map((group) => group.title)).toEqual(['Davi', 'Josy', 'Casal']);
    expect(groups[0]?.accounts.map((account) => account.nickname)).toEqual(['Nubank']);
    expect(groups[0]?.activeBalanceCents).toBe(10_000);
    expect(groups[2]?.activeBalanceCents).toBe(-30_000_000);
  });

  it('mostra as arquivadas depois das ativas quando pedido', async () => {
    await createAccount(DAVI.id, 'Zeta', 1);
    const archived = await createAccount(DAVI.id, 'Alfa', 1);
    await store.updateAccount(archived.id, { archived: true, updatedAt: archived.updatedAt });
    store.showArchived(true);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(store.groups()[0]?.accounts.map((account) => account.nickname)).toEqual([
      'Zeta',
      'Alfa',
    ]);
    expect(store.groups()[0]?.activeBalanceCents).toBe(1);
  });
});
