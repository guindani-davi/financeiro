import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  type Account,
  AccountType,
  type CreateInvestmentMovementBody,
  type InvestmentAccountDetail,
  InvestmentMovementKind,
  type SaveInvestmentSnapshotBody,
} from '@financeiro/shared';
import { of } from 'rxjs';
import { InvestmentsApi } from '../../data/investments.api';
import { InvestmentAccountPage } from './investment-account';

const ACCOUNTS = [
  { id: 'box', type: AccountType.INVESTMENT, nickname: 'Caixinha Turbo', archivedAt: null },
  { id: 'chk', type: AccountType.CHECKING, nickname: 'Conta Nubank', archivedAt: null },
] as unknown as Account[];

const DETAIL: InvestmentAccountDetail = {
  balance: { accountId: 'box', balanceCents: 122_500, snapshotDate: '2026-10-25' },
  months: [
    {
      accountId: 'box',
      referenceMonth: '2026-10-01',
      startCents: 100_000,
      endCents: 122_500,
      depositsCents: 50_000,
      withdrawalsCents: 30_000,
      adjustmentsCents: 0,
      incomeTaxCents: 1_000,
      iofCents: 200,
      endSnapshotDate: '2026-10-25',
      yieldCents: 2_500,
    },
    {
      accountId: 'box',
      referenceMonth: '2026-11-01',
      startCents: 122_500,
      endCents: 122_500,
      depositsCents: 0,
      withdrawalsCents: 0,
      adjustmentsCents: 0,
      incomeTaxCents: 0,
      iofCents: 0,
      endSnapshotDate: null,
      yieldCents: null,
    },
  ],
  snapshots: [
    {
      id: 'snap',
      accountId: 'box',
      snapshotDate: '2026-10-25',
      balanceCents: 122_500,
      updatedAt: 'x',
    },
  ],
  movements: [
    {
      id: 'mov',
      accountId: 'box',
      kind: InvestmentMovementKind.WITHDRAWAL,
      movementDate: '2026-10-20',
      grossCents: 30_000,
      incomeTaxCents: 1_000,
      iofCents: 200,
      netCents: 28_800,
      counterpartAccountId: 'chk',
      description: null,
      createdAt: 'x',
    },
  ],
};

describe('InvestmentAccountPage', () => {
  let fixture: ComponentFixture<InvestmentAccountPage>;
  const snapshots: SaveInvestmentSnapshotBody[] = [];
  const movements: CreateInvestmentMovementBody[] = [];

  const text = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  const element = <T extends HTMLElement>(selector: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(selector)!;
  const type = (selector: string, value: string) => {
    const input = element<HTMLInputElement | HTMLSelectElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  };
  const button = (label: string) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (candidate) => candidate.textContent?.trim() === label,
    )!;
  const settle = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    snapshots.length = 0;
    movements.length = 0;
    TestBed.configureTestingModule({
      imports: [InvestmentAccountPage],
      providers: [
        provideRouter([]),
        {
          provide: InvestmentsApi,
          useValue: {
            listAccounts: () => of(ACCOUNTS),
            detail: () => of(DETAIL),
            saveSnapshot: (_: string, body: SaveInvestmentSnapshotBody) => {
              snapshots.push(body);
              return of(DETAIL.snapshots[0]);
            },
            createMovement: (_: string, body: CreateInvestmentMovementBody) => {
              movements.push(body);
              return of(DETAIL.movements[0]);
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(InvestmentAccountPage);
    fixture.componentRef.setInput('accountId', 'box');
    await settle();
  });

  it('mostra o saldo do retrato, o rendimento do mês e "sem dados" sem retrato', () => {
    expect(text()).toContain('Caixinha Turbo');
    expect(text()).toMatch(/R\$\s*1\.225,00/);
    expect(text()).toContain('retrato de 25/10/2026');
    expect(text()).toMatch(/R\$\s*25,00/);
    expect(text()).toContain('sem dados');
    expect(text()).toMatch(/líquido R\$\s*288,00/);
    expect(text()).toContain('Conta Nubank');
  });

  it('registra o retrato do dia', async () => {
    button('Registrar saldo').click();
    await settle();
    type('#snapshot-date', '2026-11-30');
    type('#snapshot-value', '1.240,00');
    element<HTMLFormElement>('form[aria-label="Registrar saldo"]').requestSubmit();
    await settle();
    expect(snapshots).toEqual([{ snapshotDate: '2026-11-30', balanceCents: 124_000 }]);
  });

  it('o resgate envia bruto, IR, IOF e a conta, e mostra o líquido', async () => {
    button('Aporte ou resgate').click();
    await settle();
    // Abre como aporte, com a conta corrente já escolhida.
    expect(element<HTMLSelectElement>('#movement-kind').value).toBe(InvestmentMovementKind.DEPOSIT);
    expect(element<HTMLSelectElement>('#movement-account').value).toBe('chk');
    type('#movement-kind', InvestmentMovementKind.WITHDRAWAL);
    await settle();
    type('#movement-date', '2026-11-28');
    type('#movement-gross', '300,00');
    type('#movement-ir', '10,00');
    type('#movement-iof', '2,00');
    await settle();
    expect(element('#movement-net').textContent).toMatch(/R\$\s*288,00/);
    element<HTMLFormElement>('form[aria-label="Aporte ou resgate"]').requestSubmit();
    await settle();
    expect(movements).toEqual([
      {
        kind: InvestmentMovementKind.WITHDRAWAL,
        movementDate: '2026-11-28',
        grossCents: 30_000,
        incomeTaxCents: 1_000,
        iofCents: 200,
        counterpartAccountId: 'chk',
      },
    ]);
  });
});
