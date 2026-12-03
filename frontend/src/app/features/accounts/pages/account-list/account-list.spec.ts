import { ApplicationRef } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AccountType } from '@financeiro/shared';
import { DAVI, FakeAccountsApi, ITAU } from '../../../../testing/fake-accounts.api';
import { IAccountsApi } from '../../data/i.accounts.api';
import { AccountsStore } from '../../state/accounts.store';
import { AccountList } from './account-list';

describe('AccountList', () => {
  let fixture: ComponentFixture<AccountList>;
  let api: FakeAccountsApi;

  const element = () => fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await TestBed.inject(ApplicationRef).whenStable();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    api = new FakeAccountsApi();
    TestBed.configureTestingModule({
      imports: [AccountList],
      providers: [provideRouter([]), AccountsStore, { provide: IAccountsApi, useValue: api }],
    });
    const store = TestBed.inject(AccountsStore);
    for (const [nickname, type, cents] of [
      ['Nubank', AccountType.CHECKING, 10_000],
      ['Cartão Itaú', AccountType.CREDIT_CARD, -5_000],
      ['Caixinha', AccountType.INVESTMENT, 30_000],
      ['Caixinha Turbo', AccountType.INVESTMENT, 20_000],
    ] as const) {
      await store.createAccount({
        ownerId: DAVI.id,
        institutionId: ITAU.id,
        type,
        nickname,
        openingBalanceCents: cents,
        openingBalanceDate: '2026-11-01',
      });
    }
    fixture = TestBed.createComponent(AccountList);
    await settle();
  });

  it('mostra um subtítulo por tipo, com a quantidade e o subtotal', () => {
    const headings = [...element().querySelectorAll('h3')].map((heading) =>
      heading.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(headings).toEqual([
      'Contas correntes · 1',
      'Cartões de crédito · 1',
      'Investimentos · 2',
    ]);
    const subtotals = [...element().querySelectorAll<HTMLElement>('h3 + span')];
    expect(subtotals[1]?.textContent).toContain('50,00');
    expect(subtotals[1]?.classList).toContain('text-error');
    expect(subtotals[2]?.textContent).toMatch(/R\$\s*500,00/);
    expect(subtotals[2]?.classList).not.toContain('text-error');
  });

  it('a linha mostra a instituição sem repetir o tipo e leva para a edição', () => {
    const links = [...element().querySelectorAll<HTMLAnchorElement>('ul a')];
    const caixinha = links.find((link) => link.textContent?.includes('Caixinha Turbo'))!;
    expect(caixinha.textContent).toContain('Itaú');
    expect(caixinha.textContent).not.toContain('Investimento');
    const id = api.accounts.find((account) => account.nickname === 'Caixinha Turbo')!.id;
    expect(caixinha.getAttribute('href')).toBe(`/${id}`);
  });
});
