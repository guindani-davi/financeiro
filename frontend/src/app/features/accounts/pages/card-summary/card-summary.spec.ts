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

  async function render(fatura?: string): Promise<string> {
    fixture = TestBed.createComponent(CardSummaryPage);
    fixture.componentRef.setInput('accountId', 'acc-card');
    if (fatura) fixture.componentRef.setInput('fatura', fatura);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  }

  beforeEach(() => {
    api = new FakeAccountsApi();
    api.cardSummary = {
      accountId: 'acc-card',
      closingDay: 3,
      dueDay: 10,
      bills: [
        {
          referenceMonth: '2026-12-01',
          closingDate: '2026-12-03',
          dueDate: '2026-12-10',
          totalCents: 20_000,
          paidCents: 0,
          status: CardBillStatus.OPEN,
        },
        {
          referenceMonth: '2026-11-01',
          closingDate: '2026-11-03',
          dueDate: '2026-11-10',
          totalCents: 80_000,
          paidCents: 30_000,
          status: CardBillStatus.PARTIALLY_PAID,
        },
      ],
      closedOpenCents: 50_000,
      installments: [
        {
          description: 'LOJA X',
          purchaseDate: '2026-08-10',
          installmentCount: 10,
          totalCents: 100_000,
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

  it('mostra o em aberto, o comprometido, as compras parceladas e as faturas calculadas', async () => {
    const text = await render();
    expect(text).toContain('Fecha dia 3 · vence dia 10');
    expect(text).toMatch(/faturas fechadas\s*R\$\s*500,00/);
    expect(text).toMatch(/Comprometido.*R\$\s*700,00/);
    expect(text).toContain('LOJA X');
    expect(text).toContain('faltam 7');
    expect(text).toMatch(/novembro de 2026/i);
    expect(text).toContain('fecha 03/11 · vence 10/11');
    expect(text).toMatch(/pago R\$\s*300,00/);
    expect(text).toContain('Paga em parte');
    expect(text).toContain('Aberta');
  });

  it('o link do aviso (?fatura=) põe a fatura dele em destaque, com a situação', async () => {
    await render('2026-11');
    const card = (fixture.nativeElement as HTMLElement).querySelector(
      '[aria-label="Fatura do aviso"]',
    );
    const text = card?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toMatch(/Fatura de novembro de 2026/i);
    expect(text).toMatch(/R\$\s*800,00/);
    expect(text).toContain('vence 10/11 · paga em parte');
  });

  it('sem os dias do cartão, pede para informar', async () => {
    api.cardSummary = { ...api.cardSummary!, closingDay: null, dueDay: null, bills: [] };
    const text = await render();
    expect(text).toContain('Informe o dia do fechamento e o do vencimento');
  });
});
