import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TransactionType } from '@financeiro/shared';
import { Session } from '../../../../core/session/session';
import { SessionStore } from '../../../../core/session/session.store';
import { FakeTransactionsApi, ME, PARTNER } from '../../../../testing/fake-transactions.api';
import { ITransactionsApi } from '../../data/i.transactions.api';
import { TransactionsStore } from '../../state/transactions.store';
import { imported } from '../inbox/inbox.spec';
import { TransactionReview } from './transaction-review';

describe('TransactionReview', () => {
  let api: FakeTransactionsApi;
  let fixture: ComponentFixture<TransactionReview>;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function render(id: string): Promise<HTMLElement> {
    fixture = TestBed.createComponent(TransactionReview);
    fixture.componentRef.setInput('transactionId', id);
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change'));
  }

  function setup(user = ME): void {
    api = new FakeTransactionsApi();
    api.stored.set('m1', imported('m1', TransactionType.EXPENSE, -5_000));
    TestBed.configureTestingModule({
      imports: [TransactionReview],
      providers: [
        provideRouter([]),
        TransactionsStore,
        { provide: ITransactionsApi, useValue: api },
      ],
    });
    TestBed.inject(SessionStore).start(new Session('token', new Date('2026-12-01'), user));
  }

  it('revisa a despesa dividida em dois itens, sem mexer no valor do banco', async () => {
    setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const root = await render('m1');

    expect(root.textContent).toContain('BANCO m1');
    expect(root.textContent).toMatch(/R\$\s*50,00/);
    const type = root.querySelector<HTMLSelectElement>('select')!;
    const typeOptions = [...type.options].map((option) => option.value);
    expect(typeOptions).toContain(TransactionType.EXPENSE);
    expect(typeOptions).not.toContain(TransactionType.INCOME);

    choose(root.querySelector('select[aria-label="Subcategoria do item 1"]')!, 'sub-market');
    root.querySelector<HTMLButtonElement>('form .btn-ghost')!.click(); // dividir
    await settle();
    const amount1 = root.querySelector<HTMLInputElement>('input[aria-label="Valor do item 1"]')!;
    amount1.value = '30,00';
    amount1.dispatchEvent(new Event('input'));
    choose(root.querySelector('select[aria-label="Subcategoria do item 2"]')!, 'sub-delivery');
    const amount2 = root.querySelector<HTMLInputElement>('input[aria-label="Valor do item 2"]')!;
    amount2.value = '20,00';
    amount2.dispatchEvent(new Event('input'));
    await settle();

    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle();

    expect(api.reviewed).toEqual([
      {
        id: 'm1',
        body: {
          type: TransactionType.EXPENSE,
          referenceMonth: '2026-11-01',
          description: 'BANCO m1',
          items: [
            { subcategoryId: 'sub-market', amountCents: 3_000, notes: null },
            { subcategoryId: 'sub-delivery', amountCents: 2_000, notes: null },
          ],
          updatedAt: 'v-m1',
        },
      },
    ]);
    expect(navigate).toHaveBeenCalledWith('/transactions/inbox');
  });

  it('pagamento de fatura não leva itens', async () => {
    setup();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const root = await render('m1');
    choose(root.querySelector<HTMLSelectElement>('select')!, TransactionType.CARD_BILL_PAYMENT);
    await settle();
    expect(root.querySelector('select[aria-label="Subcategoria do item 1"]')).toBeNull();
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle();
    expect(api.reviewed[0]?.body).toMatchObject({
      type: TransactionType.CARD_BILL_PAYMENT,
      items: [],
    });
  });

  it('quem não é o dono da conta só vê', async () => {
    setup(PARTNER);
    const root = await render('m1');
    expect(root.textContent).toContain('Só o dono da conta pode revisar');
    expect(root.querySelector<HTMLFieldSetElement>('form fieldset')!.disabled).toBe(true);
  });
});
