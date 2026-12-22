import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Session } from '../../../../core/session/session';
import { SessionStore } from '../../../../core/session/session.store';
import {
  FakeTransactionsApi,
  FATHER,
  FOOD,
  ME,
  MY_ACCOUNT,
  MY_CARD,
  PARTNER_ACCOUNT,
  SHARED_ACCOUNT,
} from '../../../../testing/fake-transactions.api';
import { ITransactionsApi } from '../../data/i.transactions.api';
import { TransactionsStore } from '../../state/transactions.store';
import { TransactionList } from './transaction-list';

describe('TransactionList', () => {
  let api: FakeTransactionsApi;
  let fixture: ComponentFixture<TransactionList>;
  const settle = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    api = new FakeTransactionsApi();
    TestBed.configureTestingModule({
      imports: [TransactionList],
      providers: [
        provideRouter([]),
        TransactionsStore,
        { provide: ITransactionsApi, useValue: api },
      ],
    });
    TestBed.inject(SessionStore).start(new Session('token', new Date('2026-12-01'), ME));
    fixture = TestBed.createComponent(TransactionList);
    await settle();
  });

  it('o filtro de conta agrupa por dono, só com o apelido em cada opção', () => {
    const groups = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLOptGroupElement>(
        'select[aria-label="Conta"] optgroup',
      ),
    ].map((group) => [
      group.label,
      [...group.querySelectorAll('option')].map((option) => option.textContent?.trim()),
    ]);
    expect(groups).toEqual([
      ['Davi', [MY_ACCOUNT.nickname, MY_CARD.nickname]],
      ['Josy', [PARTNER_ACCOUNT.nickname]],
      ['Casal', [SHARED_ACCOUNT.nickname]],
    ]);
  });

  it('Exportar CSV baixa o arquivo com os filtros da lista (UC-62)', async () => {
    const created: Blob[] = [];
    const clicked: string[] = [];
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = (blob: Blob) => {
      created.push(blob);
      return 'blob:csv';
    };
    URL.revokeObjectURL = () => undefined;
    const originalClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      clicked.push(this.download);
    };
    try {
      const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
        (candidate) => candidate.textContent?.trim() === 'Exportar CSV',
      )!;
      button.click();
      await settle();
      const month = TestBed.inject(TransactionsStore).filters().referenceMonth.toIsoDate();
      expect(api.exported).toEqual([{ referenceMonth: month }]);
      expect(created).toHaveLength(1);
      expect(clicked).toEqual([`lancamentos-${month.slice(0, 7)}.csv`]);
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      HTMLAnchorElement.prototype.click = originalClick;
    }
  });
  const page = () => fixture.nativeElement as HTMLElement;
  const buttonNamed = (name: string) =>
    [...page().querySelectorAll('button')].find((candidate) =>
      candidate.textContent?.trim().startsWith(name),
    )!;
  const choose = (selector: string, value: string) => {
    const select = page().querySelector<HTMLSelectElement>(selector)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  const openMoreFilters = async () => {
    buttonNamed('Mais filtros').click();
    await settle();
  };

  it('categoria, dono e pessoa vão para a busca e para o endereço da página', async () => {
    await openMoreFilters();
    choose('#filter-category', `category:${FOOD.id}`);
    await settle();
    choose('#filter-owner', 'shared');
    await settle();
    choose('#filter-person', FATHER.id);
    await settle();

    expect(api.listed.at(-1)).toMatchObject({
      categoryId: FOOD.id,
      owner: 'shared',
      personId: FATHER.id,
    });
    const url = TestBed.inject(Router).url;
    expect(url).toContain(`categoria=category:${FOOD.id}`);
    expect(url).toContain('dono=shared');
    expect(url).toContain(`pessoa=${FATHER.id}`);
    // A categoria fica à vista, fora de "Mais filtros".
    expect(buttonNamed('Mais filtros').textContent).toContain('2');
    expect(
      [...page().querySelectorAll('button[aria-label^="Remover filtro"]')].map((chip) =>
        chip.textContent?.trim(),
      ),
    ).toEqual(['De Casal', `Parte de ${FATHER.name}`]);
  });

  it('a categoria fica à vista; a subcategoria vai como subcategoryId', async () => {
    expect(page().querySelector('#more-filters')).toBeNull();
    choose('#filter-category', 'subcategory:sub-market');
    await settle();
    expect(api.listed.at(-1)).toMatchObject({ subcategoryId: 'sub-market' });
    expect(api.listed.at(-1)).not.toHaveProperty('categoryId');
  });

  it('em Datas, começa com o mês da tela, troca as setas pelo período e busca pela data', async () => {
    await openMoreFilters();
    buttonNamed('Datas').click();
    await settle();

    const month = TestBed.inject(TransactionsStore).filters().referenceMonth.toIsoDate();
    const last = api.listed.at(-1)!;
    expect(last.referenceMonth).toBeUndefined();
    expect(last.dateFrom).toBe(month);
    expect(last.dateTo?.slice(0, 7)).toBe(month.slice(0, 7));
    expect(page().querySelector('[aria-label="Mês anterior"]')).toBeNull();
    expect(page().textContent).toContain('Pela data do lançamento');

    const from = page().querySelector<HTMLInputElement>('input[aria-label="Data inicial"]')!;
    from.value = '2099-01-01';
    from.dispatchEvent(new Event('change'));
    await settle();
    // A data inicial passou da final: a final vai junto.
    expect(api.listed.at(-1)).toMatchObject({ dateFrom: '2099-01-01', dateTo: '2099-01-01' });
  });

  it('faixa de valor: espera parar de digitar e não busca com o mínimo acima do máximo', async () => {
    await openMoreFilters();
    const [min, max] = [...page().querySelectorAll<HTMLInputElement>('app-money-input input')];
    const type = (input: HTMLInputElement, text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
    };
    type(max!, '50');
    type(min!, '80');
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 450));
    await settle();
    expect(page().textContent).toContain('O mínimo está acima do máximo');
    expect(api.listed.some((query) => query.amountMinCents !== undefined)).toBe(false);

    type(min!, '10');
    await new Promise((resolve) => setTimeout(resolve, 450));
    await settle();
    expect(api.listed.at(-1)).toMatchObject({ amountMinCents: 1_000, amountMaxCents: 5_000 });
    expect(page().textContent).toContain('De R$');
  });

  it('mostra quantos lançamentos e a soma do resultado', async () => {
    api.stored.clear();
    await api.create({
      accountId: MY_ACCOUNT.id,
      type: 'expense' as never,
      transactionDate: '2026-12-10',
      referenceMonth: '2026-12-01',
      amountCents: 2_500,
      description: 'Mercado',
      items: [],
    });
    await TestBed.inject(TransactionsStore).reload();
    await settle();
    const summary = page().querySelector('[aria-label="Soma do resultado"]');
    expect(page().textContent).toContain('1 lançamento');
    expect(summary?.textContent).toContain('25,00');
  });

  it('Limpar filtros volta ao padrão, no mesmo mês', async () => {
    await openMoreFilters();
    choose('#filter-owner', 'shared');
    await settle();
    buttonNamed('Limpar filtros').click();
    await settle();
    const month = TestBed.inject(TransactionsStore).filters().referenceMonth.toIsoDate();
    const { page: _page, limit: _limit, ...query } = api.listed.at(-1)!;
    expect(query).toEqual({ referenceMonth: month });
    expect(TestBed.inject(Router).url).toBe(`/?mes=${month.slice(0, 7)}`);
  });
  it('a busca na descrição fica em "Mais filtros" e vira etiqueta', async () => {
    await openMoreFilters();
    const search = page().querySelector<HTMLInputElement>('#filter-search')!;
    search.value = 'mercado';
    search.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 350));
    await settle();
    expect(api.listed.at(-1)).toMatchObject({ search: 'mercado' });
    const chip = page().querySelector<HTMLButtonElement>('button[aria-label^="Remover filtro"]')!;
    expect(chip.textContent?.trim()).toBe('“mercado”');
    chip.click();
    await settle();
    expect(api.listed.at(-1)).not.toHaveProperty('search');
    expect(search.value).toBe('');
  });
});

describe('TransactionList (filtros no endereço)', () => {
  it('abre com os filtros do link e o painel aberto', async () => {
    const api = new FakeTransactionsApi();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'transactions', component: TransactionList }]),
        TransactionsStore,
        { provide: ITransactionsApi, useValue: api },
      ],
    });
    TestBed.inject(SessionStore).start(new Session('token', new Date('2026-12-01'), ME));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(
      `/transactions?periodo=datas&de=2026-11-01&ate=2026-11-30&categoria=category:${FOOD.id}&min=1000`,
    );
    harness.detectChanges();
    await harness.fixture.whenStable();

    const { page: _page, limit: _limit, ...query } = api.listed.at(-1)!;
    expect(query).toEqual({
      dateFrom: '2026-11-01',
      dateTo: '2026-11-30',
      categoryId: FOOD.id,
      amountMinCents: 1_000,
    });
    const element = harness.routeNativeElement!;
    expect(element.querySelector('#more-filters')).not.toBeNull();
    expect(element.textContent).toContain('01/11/2026 a 30/11/2026');
  });
});
