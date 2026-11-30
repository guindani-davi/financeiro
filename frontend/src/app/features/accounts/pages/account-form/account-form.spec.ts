import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AccountType } from '@financeiro/shared';
import { DAVI, FakeAccountsApi, ITAU, OLD_BANK } from '../../../../testing/fake-accounts.api';
import { SHARED_OWNER } from '../../account-labels';
import { IAccountsApi } from '../../data/i.accounts.api';
import { AccountsStore } from '../../state/accounts.store';
import { AccountForm } from './account-form';

function element(fixture: ComponentFixture<AccountForm>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function setValue(fixture: ComponentFixture<AccountForm>, selector: string, value: string): void {
  const field = element(fixture).querySelector<HTMLInputElement | HTMLSelectElement>(selector);
  if (!field) throw new Error(`campo ${selector} não encontrado`);
  field.value = value;
  field.dispatchEvent(new Event('input'));
  field.dispatchEvent(new Event('change'));
  field.dispatchEvent(new Event('blur'));
}

async function submit(fixture: ComponentFixture<AccountForm>): Promise<void> {
  element(fixture).querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
  await fixture.whenStable();
}

describe('AccountForm', () => {
  let api: FakeAccountsApi;
  let fixture: ComponentFixture<AccountForm>;

  async function open(accountId?: string): Promise<void> {
    fixture = TestBed.createComponent(AccountForm);
    if (accountId) fixture.componentRef.setInput('accountId', accountId);
    await fixture.whenStable();
  }

  beforeEach(() => {
    api = new FakeAccountsApi();
    TestBed.configureTestingModule({
      imports: [AccountForm],
      providers: [provideRouter([]), AccountsStore, { provide: IAccountsApi, useValue: api }],
    });
  });

  it('mostra o que falta e não chama a API', async () => {
    await open();
    await submit(fixture);
    const text = element(fixture).textContent ?? '';
    expect(text).toContain('Escolha o dono da conta.');
    expect(text).toContain('Escolha a instituição.');
    expect(text).toContain('Informe um apelido.');
    expect(api.created).toHaveLength(0);
  });

  it('cria a conta do casal lendo o valor em reais', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await open();

    setValue(fixture, '#owner', SHARED_OWNER);
    setValue(fixture, '#institution', ITAU.id);
    setValue(fixture, '#type', AccountType.FINANCING);
    setValue(fixture, '#nickname', '  Apartamento  ');
    setValue(fixture, '#opening-balance', '-300.000,00');
    setValue(fixture, '#opening-date', '2026-11-01');
    await submit(fixture);
    expect(api.created).toEqual([
      {
        ownerId: null,
        institutionId: ITAU.id,
        type: AccountType.FINANCING,
        nickname: 'Apartamento',
        openingBalanceCents: -30_000_000,
        openingBalanceDate: '2026-11-01',
        closingDay: null,
        dueDay: null,
      },
    ]);
    expect(navigate).toHaveBeenCalledWith('/accounts');
  });

  it('recusa valor inválido no saldo', async () => {
    await open();
    setValue(fixture, '#opening-balance', '12,345');
    await submit(fixture);
    expect(element(fixture).textContent).toContain('Informe um valor, ex.: 1.234,56.');
  });

  it('na edição, preenche o formulário e não oferece instituição arquivada que não é a atual', async () => {
    const account = await new Promise<{ id: string }>((resolve) =>
      api
        .createAccount({
          ownerId: DAVI.id,
          institutionId: ITAU.id,
          type: AccountType.CHECKING,
          nickname: 'Conta Itaú',
          openingBalanceCents: 123_456,
          openingBalanceDate: '2026-11-01',
        })
        .subscribe(resolve),
    );
    await open(account.id);

    const nickname = element(fixture).querySelector<HTMLInputElement>('#nickname');
    const balance = element(fixture).querySelector<HTMLInputElement>('#opening-balance');
    expect(nickname?.value).toBe('Conta Itaú');
    expect(balance?.value).toBe('1.234,56');

    const options = [
      ...element(fixture).querySelectorAll<HTMLOptionElement>('#institution option'),
    ].map((option) => option.value);
    expect(options).toContain(ITAU.id);
    expect(options).not.toContain(OLD_BANK.id);
  });

  it('cartão: pede o dia do fechamento e o do vencimento', async () => {
    await open();
    setValue(fixture, '#owner', DAVI.id);
    setValue(fixture, '#institution', ITAU.id);
    setValue(fixture, '#type', AccountType.CREDIT_CARD);
    setValue(fixture, '#nickname', 'Cartão Itaú');
    await fixture.whenStable();
    await submit(fixture);
    expect(api.created).toEqual([]);
    expect(element(fixture).textContent).toContain('Informe um dia de 1 a 31.');

    setValue(fixture, '#closing-day', '3');
    setValue(fixture, '#due-day', '10');
    await submit(fixture);
    expect(api.created[0]).toMatchObject({
      type: AccountType.CREDIT_CARD,
      closingDay: 3,
      dueDay: 10,
    });
  });
});
