import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { MonthDashboard } from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { IDashboardApi } from '../../data/i.dashboard.api';
import { DashboardStore } from '../../state/dashboard.store';
import { MonthDashboardPage } from './month-dashboard';

const DATA: MonthDashboard = {
  referenceMonth: '2026-11-01',
  reviewPendingCount: 2,
  budget: {
    budgetedCents: 300_000,
    realizedCents: 120_000,
    pendingCents: 20_000,
    budgetedRealizedCents: 100_000,
    budgetedPendingCents: 20_000,
  },
  receivableOpenCents: 0,
  benefitIncomeCents: 0,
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
      isUnclassified: false,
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
      isUnclassified: false,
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
      isUnclassified: false,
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

  it('avisa quantos lançamentos do banco esperam revisão', async () => {
    const root = await render();
    const banner = root.querySelector<HTMLAnchorElement>('a[href="/transactions/inbox"]');
    expect(banner?.textContent?.replace(/\s+/g, ' ')).toContain(
      '2 lançamentos do banco esperam revisão.',
    );
  });

  it('pede o mês atual e troca de mês pelas setas', async () => {
    const element = await render();
    element.querySelector<HTMLButtonElement>('[aria-label="Mês anterior"]')?.click();
    await settle();
    expect(api.months).toHaveLength(2);
    expect(api.months[1]! < api.months[0]!).toBe(true);
  });
});
