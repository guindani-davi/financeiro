import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type PeriodReport, type PeriodReportQuery, REPORT_SHARED_OWNER } from '@financeiro/shared';
import { of } from 'rxjs';
import { SessionStore } from '../../../../core/session/session.store';
import { ReportsApi } from '../../data/reports.api';
import { percentOf, ReportsPage } from './reports-page';

const REPORT: PeriodReport = {
  from: '2026-10-01',
  to: '2026-11-01',
  months: ['2026-10-01', '2026-11-01'],
  totals: [
    {
      referenceMonth: '2026-10-01',
      incomeCents: 500_000,
      expenseCents: 15_000,
      balanceCents: 485_000,
    },
    { referenceMonth: '2026-11-01', incomeCents: 0, expenseCents: 25_000, balanceCents: -25_000 },
  ],
  expenseCategories: [
    {
      categoryId: 'food',
      name: 'Alimentação',
      totalCents: 30_000,
      benefitCents: 0,
      subcategories: [
        { subcategoryId: 'market', name: 'Mercado', totalCents: 30_000, benefitCents: 0, order: 1 },
      ],
      isPrivateSummary: false,
      order: 1,
    },
    {
      categoryId: null,
      name: 'Mesada — Josy',
      totalCents: 10_000,
      benefitCents: 0,
      subcategories: [],
      isPrivateSummary: true,
      order: 2,
    },
  ],
  expenseSeries: [
    {
      key: 'food',
      name: 'Alimentação',
      totalCents: 30_000,
      monthly: [10_000, 20_000],
      isPrivateSummary: false,
    },
  ],
  incomeSources: [
    {
      key: 'caju',
      name: 'Caju',
      totalCents: 500_000,
      benefitCents: 500_000,
      monthly: [500_000, 0],
      isPrivateSummary: false,
    },
  ],
};

describe('ReportsPage', () => {
  let fixture: ComponentFixture<ReportsPage>;
  const queries: PeriodReportQuery[] = [];
  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent?.replace(/\s+/g, ' ') ?? '';
  const settle = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };
  const tab = (label: string) =>
    [...root().querySelectorAll('nav[aria-label="Relatórios"] button')]
      .find((button) => button.textContent?.trim() === label)!
      .dispatchEvent(new Event('click'));

  beforeEach(async () => {
    queries.length = 0;
    TestBed.configureTestingModule({
      imports: [ReportsPage],
      providers: [
        provideRouter([]),
        { provide: SessionStore, useValue: { currentUser: () => ({ id: 'me' }) } },
        {
          provide: ReportsApi,
          useValue: {
            period: (query: PeriodReportQuery) => {
              queries.push(query);
              return of(REPORT);
            },
            listAccounts: () =>
              of([
                {
                  id: 'a1',
                  ownerId: 'josy',
                  type: 'checking',
                  nickname: 'Conta Itaú',
                  archivedAt: null,
                },
                {
                  id: 'a2',
                  ownerId: 'me',
                  type: 'checking',
                  nickname: 'Conta Itaú',
                  archivedAt: null,
                },
              ]),
            listUsers: () =>
              of([
                { id: 'me', name: 'Davi', email: 'd@x' },
                { id: 'josy', name: 'Josy', email: 'j@x' },
              ]),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ReportsPage);
    await settle();
  });

  it('o filtro de conta agrupa por dono: contas de mesmo apelido ficam distinguíveis', () => {
    const groups = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLOptGroupElement>(
        '#report-account optgroup',
      ),
    ].map((group) => [
      group.label,
      [...group.querySelectorAll('option')].map((option) => option.value),
    ]);
    expect(groups).toEqual([
      ['Davi', ['a2']],
      ['Josy', ['a1']],
    ]);
  });

  it('pede os últimos 12 meses e mostra as despesas por categoria, com a mesada numa linha', () => {
    expect(queries[0]!.to.slice(8)).toBe('01');
    expect(text()).toMatch(/Total no período:\s*R\$\s*400,00/);
    expect(text()).toContain('Mesada — Josy');
    expect(text()).toContain('75%');
  });

  it('o filtro de pessoa refaz o relatório com o casal', async () => {
    const select = root().querySelector<HTMLSelectElement>('#report-owner')!;
    select.value = REPORT_SHARED_OWNER;
    select.dispatchEvent(new Event('change'));
    await settle();
    expect(queries.at(-1)).toMatchObject({ ownerId: REPORT_SHARED_OWNER });
  });

  it('evolução mês a mês e receitas por fonte', async () => {
    tab('Evolução');
    await settle();
    expect(text()).toMatch(/-R\$\s*250,00/);
    expect(text()).toContain('Uma categoria ao longo dos meses');
    tab('Receitas por fonte');
    await settle();
    expect(text()).toContain('Caju');
    expect(text()).toContain('benefício');
  });

  it('a média arredonda para centavos inteiros (período de 3 meses)', async () => {
    fixture.destroy();
    REPORT.months.push('2026-12-01');
    fixture = TestBed.createComponent(ReportsPage);
    await settle();
    // 400,00 ÷ 3 = 133,33
    expect(text()).toMatch(/média por mês\s*R\$\s*133,33/);
    REPORT.months.pop();
  });

  it('percentual inteiro', () => {
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(5, 0)).toBe(0);
  });
});
