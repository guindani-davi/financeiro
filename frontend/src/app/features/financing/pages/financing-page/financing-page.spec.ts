import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  type Account,
  AccountType,
  FinancingPrepaymentMode,
  type FinancingSummary,
  type SaveFinancingInstallmentBody,
} from '@financeiro/shared';
import { of } from 'rxjs';
import { FinancingApi } from '../../data/financing.api';
import { FinancingPage, parseRate } from './financing-page';

const ACCOUNTS = [
  {
    id: 'fin',
    ownerId: null,
    type: AccountType.FINANCING,
    nickname: 'Apartamento',
    archivedAt: null,
  },
  {
    id: 'chk',
    ownerId: null,
    type: AccountType.CHECKING,
    nickname: 'Conta casal',
    archivedAt: null,
  },
] as unknown as Account[];

const SUMMARY: FinancingSummary = {
  accountId: 'fin',
  contract: {
    id: 'c',
    accountId: 'fin',
    principalCents: 30_000_000,
    contractDate: '2025-01-15',
    annualRateBp: 950,
    termMonths: 360,
    initialBalanceCents: 21_000_000,
    firstInstallmentNumber: 13,
    firstDueDate: '2026-11-10',
    updatedAt: 'x',
  },
  balanceCents: 20_940_000,
  amortizedCents: 60_000,
  interestPaidCents: 200_000,
  insuranceAndFeesPaidCents: 10_000,
  installments: [
    {
      id: 'i13',
      number: 13,
      dueDate: '2026-11-10',
      totalCents: 270_000,
      amortizationCents: 60_000,
      interestCents: 200_000,
      insuranceCents: 8_000,
      feesCents: 2_000,
      paidOn: '2026-11-09',
      transactionId: 't1',
    },
  ],
  prepayments: [
    {
      id: 'p1',
      prepaidOn: '2026-11-20',
      amountCents: 1_000_000,
      mode: FinancingPrepaymentMode.REDUCE_TERM,
      reportedBalanceCents: 19_939_000,
      computedBalanceCents: 19_940_000,
      counterpartAccountId: 'chk',
    },
  ],
  remainingInstallments: 331,
  projection: [
    {
      number: 14,
      dueDate: '2026-12-10',
      amortizationCents: 60_000,
      interestCents: 150_000,
      insuranceCents: 8_000,
      feesCents: 2_000,
      totalCents: 220_000,
      balanceAfterCents: 19_880_000,
    },
  ],
  projectedInterestCents: 12_345_600,
  projectedEndDate: '2054-06-10',
};

describe('FinancingPage', () => {
  let fixture: ComponentFixture<FinancingPage>;
  const created: SaveFinancingInstallmentBody[] = [];
  const text = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  const settle = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    created.length = 0;
    TestBed.configureTestingModule({
      imports: [FinancingPage],
      providers: [
        provideRouter([]),
        {
          provide: FinancingApi,
          useValue: {
            listAccounts: () => of(ACCOUNTS),
            listUsers: () => of([]),
            summary: () => of(SUMMARY),
            createInstallment: (_: string, body: SaveFinancingInstallmentBody) => {
              created.push(body);
              return of(SUMMARY);
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(FinancingPage);
    await settle();
  });

  it('mostra o saldo devedor, a divergência com a Caixa e a projeção', () => {
    expect(text()).toMatch(/Saldo devedor\s*R\$\s*209\.400,00/);
    expect(text()).toContain('331 parcelas');
    expect(text()).toContain('paga 09/11');
    expect(text()).toMatch(/diferença\s*-R\$\s*10,00/);
    expect(text()).toContain('Projeção SAC');
  });

  it('a parcela nova vem da projeção e o total é a soma das partes', async () => {
    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (candidate) => candidate.textContent?.trim() === 'Lançar parcela',
    )!;
    button.click();
    await settle();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector<HTMLInputElement>('#installment-number')!.value).toBe('14');
    expect(root.querySelector('#installment-total')!.textContent).toMatch(/R\$\s*2\.200,00/);
    root.querySelector<HTMLFormElement>('form[aria-label="Parcela"]')!.requestSubmit();
    await settle();
    expect(created).toEqual([
      {
        number: 14,
        dueDate: '2026-12-10',
        totalCents: 220_000,
        amortizationCents: 60_000,
        interestCents: 150_000,
        insuranceCents: 8_000,
        feesCents: 2_000,
        paidOn: null,
        transactionId: null,
      },
    ]);
  });

  it('lê a taxa anual em %', () => {
    expect(parseRate('9,5')).toBe(950);
    expect(parseRate('0')).toBe(0);
    expect(parseRate('abc')).toBeNull();
  });
});
