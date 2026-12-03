import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Transaction, TransactionItem, TransactionType } from '@financeiro/shared';
import { Session } from '../../../../core/session/session';
import { SessionStore } from '../../../../core/session/session.store';
import {
  FakeTransactionsApi,
  ME,
  MY_ACCOUNT,
  MY_CARD,
  SHARED_ACCOUNT,
} from '../../../../testing/fake-transactions.api';
import { ITransactionsApi } from '../../data/i.transactions.api';
import { TransactionsStore } from '../../state/transactions.store';
import { QuickEntry } from './quick-entry';

const delivery = (id: string) =>
  new Transaction(
    id,
    MY_ACCOUNT.id,
    TransactionType.EXPENSE,
    '2026-11-20',
    '2026-11-01',
    -1_000,
    'iFood',
    null,
    [new TransactionItem(`${id}-i`, 'sub-delivery', 1_000, null, false)],
    `v-${id}`,
  );

describe('QuickEntry', () => {
  let api: FakeTransactionsApi;
  let fixture: ComponentFixture<QuickEntry>;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    try {
      localStorage.removeItem('financeiro.quick-entry-account');
    } catch {
      // sem armazenamento
    }
    api = new FakeTransactionsApi();
    api.stored.set('d1', delivery('d1'));
    api.stored.set('d2', delivery('d2'));
    TestBed.configureTestingModule({
      imports: [QuickEntry],
      providers: [
        provideRouter([]),
        TransactionsStore,
        { provide: ITransactionsApi, useValue: api },
      ],
    });
    TestBed.inject(SessionStore).start(new Session('token', new Date('2026-12-01'), ME));
    fixture = TestBed.createComponent(QuickEntry);
    await settle();
  });

  it('agrupa as contas por dono, só com o apelido em cada opção', () => {
    const groups = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLOptGroupElement>(
        '#quick-account optgroup',
      ),
    ].map((group) => [
      group.label,
      [...group.querySelectorAll('option')].map((option) => option.textContent?.trim()),
    ]);
    // Aqui a ordem é a da tela (benefícios primeiro, depois pelo apelido), não por tipo.
    expect(groups).toEqual([
      ['Davi', [MY_CARD.nickname, MY_ACCOUNT.nickname]],
      ['Casal', [SHARED_ACCOUNT.nickname]],
    ]);
  });

  it('mostra as mais usadas primeiro, salva e deixa pronto o próximo', async () => {
    const root = fixture.nativeElement as HTMLElement;
    const chips = [...root.querySelectorAll('[aria-label="Subcategorias mais usadas"] button')];
    expect(chips[0]?.textContent?.trim()).toBe('Delivery');

    const account = root.querySelector<HTMLSelectElement>('#quick-account')!;
    account.value = MY_ACCOUNT.id;
    account.dispatchEvent(new Event('change'));
    const amount = root.querySelector<HTMLInputElement>('#quick-amount')!;
    amount.value = '25,90';
    amount.dispatchEvent(new Event('input'));
    await settle();
    (
      [
        ...root.querySelectorAll('[aria-label="Subcategorias mais usadas"] button'),
      ][0] as HTMLButtonElement
    ).click();
    await settle();
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle();

    expect(api.created.at(-1)).toMatchObject({
      accountId: MY_ACCOUNT.id,
      type: TransactionType.EXPENSE,
      amountCents: 2_590,
      description: 'Delivery',
      items: [{ subcategoryId: 'sub-delivery', amountCents: 2_590 }],
    });
    expect(root.textContent).toMatch(/Salvo: R\$\s*25,90 em Delivery/);
    expect(amount.value).toBe('');
  });
});
