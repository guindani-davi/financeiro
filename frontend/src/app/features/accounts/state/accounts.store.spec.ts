import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AccountType } from '@financeiro/shared';
import { DAVI, FakeAccountsApi, ITAU, JOSY } from '../../../testing/fake-accounts.api';
import { IAccountsApi } from '../data/i.accounts.api';
import { AccountsStore } from './accounts.store';

describe('AccountsStore', () => {
  let api: FakeAccountsApi;
  let store: AccountsStore;

  async function createAccount(
    ownerId: string | null,
    nickname: string,
    cents: number,
    type: AccountType = AccountType.CHECKING,
  ) {
    return store.createAccount({
      ownerId,
      institutionId: ITAU.id,
      type,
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

  it('separa as contas do dono por tipo, na ordem do formulário, só os tipos que existem', async () => {
    await createAccount(DAVI.id, 'Caixinha', 30_000, AccountType.INVESTMENT);
    await createAccount(DAVI.id, 'Cartão Itaú', -5_000, AccountType.CREDIT_CARD);
    await createAccount(DAVI.id, 'Nubank', 10_000);
    await createAccount(DAVI.id, 'Caixinha Turbo', 20_000, AccountType.INVESTMENT);
    await createAccount(DAVI.id, 'Cartão Nubank', -2_500, AccountType.CREDIT_CARD);
    await createAccount(JOSY.id, 'Caju', 1_000, AccountType.BENEFIT);
    await TestBed.inject(ApplicationRef).whenStable();

    const [davi, josy] = store.groups();
    expect(
      davi?.types.map((group) => [
        group.type,
        group.accounts.map((account) => account.nickname),
        group.activeBalanceCents,
      ]),
    ).toEqual([
      [AccountType.CHECKING, ['Nubank'], 10_000],
      [AccountType.CREDIT_CARD, ['Cartão Itaú', 'Cartão Nubank'], -7_500],
      [AccountType.INVESTMENT, ['Caixinha', 'Caixinha Turbo'], 50_000],
    ]);
    expect(davi?.activeBalanceCents).toBe(52_500);
    expect(josy?.types.map((group) => group.type)).toEqual([AccountType.BENEFIT]);
  });

  it('no tipo, a arquivada fica no fim e não entra no subtotal', async () => {
    await createAccount(DAVI.id, 'Zeta', 1_000, AccountType.INVESTMENT);
    const archived = await createAccount(DAVI.id, 'Alfa', 5_000, AccountType.INVESTMENT);
    await store.updateAccount(archived.id, { archived: true, updatedAt: archived.updatedAt });
    store.showArchived(true);
    await TestBed.inject(ApplicationRef).whenStable();

    const [investments] = store.groups()[0]?.types ?? [];
    expect(investments?.accounts.map((account) => account.nickname)).toEqual(['Zeta', 'Alfa']);
    expect(investments?.activeBalanceCents).toBe(1_000);
  });
});
