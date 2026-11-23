import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CardBillStatus } from '@financeiro/shared';
import { FakeAccountsApi } from '../../../../testing/fake-accounts.api';
import { IAccountsApi } from '../../data/i.accounts.api';
import { AccountsStore } from '../../state/accounts.store';
import { CardSummaryPage } from './card-summary';

describe('CardSummaryPage', () => {
  let api: FakeAccountsApi;
  let fixture: ComponentFixture<CardSummaryPage>;

  async function render(): Promise<string> {
    fixture = TestBed.createComponent(CardSummaryPage);
    fixture.componentRef.setInput('accountId', 'acc-card');
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  }

  beforeEach(() => {
    api = new FakeAccountsApi();
    api.cardSummary = {
      accountId: 'acc-card',
      bills: [
        {
          id: 'b1',
          referenceMonth: '2026-11-01',
          closingDate: '2026-11-03',
          dueDate: '2026-11-10',
          totalCents: 80_000,
          minimumPaymentCents: 12_000,
          paidCents: 0,
          status: CardBillStatus.UNPAID,
        },
      ],
      installments: [
        {
          description: 'LOJA X',
          purchaseDate: '2026-08-10',
          installmentCount: 10,
          lastInstallmentNumber: 3,
          installmentCents: 10_000,
          remainingCount: 7,
          remainingCents: 70_000,
        },
      ],
      committedFutureCents: 70_000,
    };
    TestBed.configureTestingModule({
      imports: [CardSummaryPage],
      providers: [provideRouter([]), AccountsStore, { provide: IAccountsApi, useValue: api }],
    });
  });

  it('mostra o comprometido, as compras parceladas e as faturas', async () => {
    const text = await render();
    expect(text).toMatch(/comprometido.*R\$\s*700,00/);
    expect(text).toContain('LOJA X');
    expect(text).toContain('parcela 3/10');
    expect(text).toContain('faltam 7');
    expect(text).toMatch(/novembro de 2026/i);
    expect(text).toContain('vence 10/11');
    expect(text).toContain('Em aberto');
  });
});
