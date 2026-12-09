import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type MonthDashboard } from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { IDashboardApi } from '../../data/i.dashboard.api';
import { DashboardStore } from '../../state/dashboard.store';
import { MonthDashboardPage } from './month-dashboard';

const DATA: MonthDashboard = {
  referenceMonth: '2026-11-01',
  receivables: { monthOpenCents: 30_000, overdueOpenCents: 5_000, totalOpenCents: 50_000 },
  benefitIncomeCents: 0,
  netWorthCents: 1_234_500,
  reserves: [
    {
      reserveId: 'r1',
      name: 'Reserva de emergência',
      balanceCents: 900_000,
      targetCents: 3_000_000,
      percentOfTarget: 30,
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
      order: 1,
      benefitCents: 0,
      subcategories: [
        {
          subcategoryId: 'sub-rent',
          name: 'Parcela do apartamento',
          totalCents: 1_000_000,
          benefitCents: 0,
          order: 1,
        },
      ],
    },
    {
      categoryId: null,
      name: 'Mesada — Josy',
      totalCents: 200_000,
      isPrivateSummary: true,
      order: 2,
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
      order: 3,
      benefitCents: 0,
      subcategories: [],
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

  const button = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll('button')].find((item) => item.textContent?.trim() === label)!;

  async function render(): Promise<HTMLElement> {
    fixture = TestBed.createComponent(MonthDashboardPage);
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    try {
      localStorage.removeItem('financeiro.dashboard-chart');
    } catch {
      // sem armazenamento: o Início abre em barras
    }
    api = new FakeDashboardApi();
    TestBed.configureTestingModule({
      imports: [MonthDashboardPage],
      providers: [provideRouter([]), DashboardStore, { provide: IDashboardApi, useValue: api }],
    });
  });

  it('mostra os totais e a mesada do outro como uma linha', async () => {
    const text = (await render()).textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toMatch(/Receitas\s*R\$ 10\.000,00/);
    // Real: a parte das pessoas ainda em aberto (R$ 300) conta como despesa do casal.
    expect(text).toMatch(/Despesas\s*R\$ 12\.300,00/);
    expect(text).toContain('-R$ 2.300,00');
    expect(text).toMatch(/Inclui\s*R\$\s*300,00 que as pessoas ainda devem do mês/);
    expect(text).toContain('Mesada — Josy');
    expect(text).toContain('Receitas por categoria');
  });

  it('tocar numa categoria abre as subcategorias; "Todas as categorias" volta', async () => {
    const root = await render();
    const bar = (start: string) =>
      [...root.querySelectorAll<HTMLButtonElement>('app-bar-chart button[aria-label]')].find(
        (item) => item.getAttribute('aria-label')!.startsWith(start),
      );
    expect(bar('Mesada — Josy')!.getAttribute('aria-label')).not.toContain('Abrir');
    bar('Moradia')!.click();
    await settle();
    expect(root.querySelector('#expense-title')?.textContent).toContain('› Moradia');
    expect(bar('Parcela do apartamento')).toBeDefined();

    button(root, 'Todas as categorias').click();
    await settle();
    expect(root.querySelector('#expense-title')?.textContent).not.toContain('›');
    expect(bar('Moradia')).toBeDefined();
  });

  it('Barras | Pizza troca os dois gráficos e lembra a escolha', async () => {
    const root = await render();
    expect(root.querySelectorAll('app-bar-chart')).toHaveLength(2);

    button(root, 'Pizza').click();
    await settle();
    expect(root.querySelectorAll('app-pie-chart')).toHaveLength(2);
    expect(root.querySelector('app-bar-chart')).toBeNull();
    expect(root.textContent).not.toContain('Bolso x benefício');
    expect(localStorage.getItem('financeiro.dashboard-chart')).toBe('pie');
  });

  it('abre em pizza quando a escolha está gravada; a legenda abre as subcategorias', async () => {
    localStorage.setItem('financeiro.dashboard-chart', 'pie');
    const root = await render();
    const entry = (start: string) =>
      [...root.querySelectorAll<HTMLButtonElement>('app-pie-chart li button')].find((item) =>
        item.getAttribute('aria-label')!.startsWith(start),
      );
    expect(button(root, 'Pizza').getAttribute('aria-pressed')).toBe('true');
    entry('Moradia')!.click();
    await settle();
    expect(root.querySelector('#expense-title')?.textContent).toContain('› Moradia');
    expect(entry('Parcela do apartamento')).toBeDefined();

    button(root, 'Todas as categorias').click();
    await settle();
    expect(entry('Moradia')).toBeDefined();
  });

  it('não mostra planejamento, cartões nem o saldo das contas', async () => {
    const text = (await render()).textContent ?? '';
    for (const gone of [
      'Contas a vencer',
      'Orçamento do mês',
      'Saldo das contas',
      'Fatura atual',
    ]) {
      expect(text).not.toContain(gone);
    }
  });

  it('"Se pagarem no mês" mostra o saldo e as despesas sem o que as pessoas devem', async () => {
    const root = await render();
    button(root, 'Se pagarem no mês').click();
    await settle();
    const text = root.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toMatch(/Despesas\s*R\$ 12\.000,00/);
    expect(text).toContain('-R$ 2.000,00');
    expect(button(root, 'Se pagarem no mês').getAttribute('aria-pressed')).toBe('true');
  });

  it('A receber mostra o do mês e o atrasado', async () => {
    const card = [...(await render()).querySelectorAll('a')].find((link) =>
      link.textContent?.includes('A receber'),
    )!;
    const text = card.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toMatch(/Do mês\s*R\$\s*300,00/);
    expect(text).toMatch(/Atrasado\s*R\$\s*50,00/);
  });

  it('o patrimônio pode contar tudo o que as pessoas devem', async () => {
    const root = await render();
    const netWorth = () =>
      root
        .querySelector('section[aria-labelledby="net-worth-title"]')
        ?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(netWorth()).toMatch(/R\$\s*12\.345,00/);
    button(root, 'Se pagarem tudo').click();
    await settle();
    expect(netWorth()).toMatch(/R\$\s*12\.845,00/);
    expect(netWorth()).toMatch(/Inclui\s*R\$\s*500,00 a receber de pessoas/);
  });

  it('mostra as reservas com o % do alvo', async () => {
    const text = (await render()).textContent?.replace(/\s+/g, ' ') ?? '';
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
