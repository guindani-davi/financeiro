import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { MonthDashboard } from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { IDashboardApi } from '../../data/i.dashboard.api';
import { DashboardStore } from '../../state/dashboard.store';
import { MonthDashboardPage } from './month-dashboard';

const DATA: MonthDashboard = {
  referenceMonth: '2026-11-01',
  budget: {
    budgetedCents: 300_000,
    realizedCents: 120_000,
    pendingCents: 20_000,
    budgetedRealizedCents: 100_000,
    budgetedPendingCents: 20_000,
  },
  receivableOpenCents: 0,
  benefitIncomeCents: 0,
  netWorthCents: 1_234_500,
  cards: [
    {
      accountId: 'card-1',
      nickname: 'Nubank',
      hasDays: true,
      closedOpenCents: 45_000,
      openBill: {
        referenceMonth: '2026-12-01',
        closingDate: '2026-12-03',
        dueDate: '2026-12-10',
        totalCents: 32_000,
      },
    },
    { accountId: 'card-2', nickname: 'Inter', hasDays: false, closedOpenCents: 0, openBill: null },
  ],
  reserves: [
    {
      reserveId: 'r1',
      name: 'Reserva de emergência',
      balanceCents: 900_000,
      targetCents: 3_000_000,
      percentOfTarget: 30,
    },
  ],
  upcomingBills: [
    {
      occurrenceId: 'o1',
      name: 'Condomínio',
      dueDate: '2026-11-10',
      expectedAmountCents: 80_000,
      isOverdue: true,
    },
  ],
  incomeCents: 1_000_000,
  expenseCents: 1_200_000,
  balanceCents: -200_000,
  expenseCategories: [
    {
      categoryId: 'cat-home',
      name: 'Moradia',
      totalCents: 1_000_000,
      isPrivateSummary: false,
      benefitCents: 0,
      subcategories: [
        { subcategoryId: 'sub-rent', name: 'Parcela do apartamento', totalCents: 1_000_000 },
      ],
    },
    {
      categoryId: null,
      name: 'Mesada — Josy',
      totalCents: 200_000,
      isPrivateSummary: true,
      benefitCents: 0,
      subcategories: [],
    },
  ],
  incomeCategories: [
    {
      categoryId: 'cat-salary',
      name: 'Salário',
      totalCents: 1_000_000,
      isPrivateSummary: false,
      benefitCents: 0,
      subcategories: [],
    },
  ],
  accounts: [
    {
      accountId: 'a1',
      nickname: 'Conta Itaú',
      ownerId: 'u1',
      ownerName: 'Davi',
      balanceCents: 50_000,
    },
    {
      accountId: 'a2',
      nickname: 'Apartamento',
      ownerId: null,
      ownerName: 'Casal',
      balanceCents: -30_000_000,
    },
  ],
};

class FakeDashboardApi extends IDashboardApi {
  public readonly months: string[] = [];

  public getMonth(referenceMonth: string): Observable<MonthDashboard> {
    this.months.push(referenceMonth);
    return of({ ...DATA, referenceMonth });
  }
}

describe('MonthDashboardPage', () => {
  let api: FakeDashboardApi;

  let fixture: ComponentFixture<MonthDashboardPage>;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function render(): Promise<HTMLElement> {
    fixture = TestBed.createComponent(MonthDashboardPage);
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    api = new FakeDashboardApi();
    TestBed.configureTestingModule({
      imports: [MonthDashboardPage],
      providers: [provideRouter([]), DashboardStore, { provide: IDashboardApi, useValue: api }],
    });
  });

  it('mostra os totais, a mesada do outro como uma linha e os saldos por dono', async () => {
    const text = (await render()).textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toMatch(/Receitas\s*R\$ 10\.000,00/);
    expect(text).toMatch(/Despesas\s*R\$ 12\.000,00/);
    expect(text).toContain('-R$ 2.000,00');
    expect(text).toContain('Mesada — Josy');
    expect(text).toContain('Parcela do apartamento');
    expect(text).toContain('Casal');
  });

  it('mostra os cartões: em aberto nas fechadas e a fatura atual (UC-60)', async () => {
    const text = (await render()).textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toMatch(/Em aberto nas fechadas:\s*R\$\s*450,00/);
    expect(text).toMatch(/Fatura atual:\s*R\$\s*320,00 · fecha 03\/12 · vence 10\/12/);
    expect(text).toContain('Informe o dia do fechamento e o do vencimento');
  });

  it('mostra o patrimônio e as reservas com o % do alvo', async () => {
    const text = (await render()).textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toMatch(/Patrimônio\s*R\$\s*12\.345,00/);
    expect(text).toMatch(/Reserva de emergência\s*R\$\s*9\.000,00\s*\(30%\)/);
  });

  it('pede o mês atual e troca de mês pelas setas', async () => {
    const element = await render();
    element.querySelector<HTMLButtonElement>('[aria-label="Mês anterior"]')?.click();
    await settle();
    expect(api.months).toHaveLength(2);
    expect(api.months[1]! < api.months[0]!).toBe(true);
  });

  it('refresh() busca o mesmo mês de novo (ao voltar ao Início depois de lançar)', async () => {
    await render();
    TestBed.inject(DashboardStore).refresh();
    await settle();
    expect(api.months).toHaveLength(2);
    expect(api.months[1]).toBe(api.months[0]);
  });
});
