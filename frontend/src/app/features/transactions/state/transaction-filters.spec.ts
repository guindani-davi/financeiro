import { ReferenceMonth, TransactionType } from '@financeiro/shared';
import {
  defaultTransactionFilters,
  extraFilterCount,
  filtersFromParams,
  filtersToParams,
  hasFilterParams,
  monthBounds,
  type TransactionFilters,
  toListQuery,
} from './transaction-filters';

describe('transaction-filters', () => {
  const base: TransactionFilters = {
    ...defaultTransactionFilters(new Date('2026-12-15T12:00:00Z')),
  };

  it('no período por mês, manda só a competência', () => {
    expect(toListQuery(base)).toEqual({ referenceMonth: '2026-12-01' });
  });

  it('no período por datas, manda as datas e não o mês', () => {
    expect(
      toListQuery({ ...base, period: 'dates', dateFrom: '2026-12-10', dateTo: '2026-12-20' }),
    ).toEqual({ dateFrom: '2026-12-10', dateTo: '2026-12-20' });
  });

  it('categoria inteira vira categoryId; subcategoria vira subcategoryId', () => {
    expect(toListQuery({ ...base, category: 'category:c1' })).toMatchObject({ categoryId: 'c1' });
    expect(toListQuery({ ...base, category: 'subcategory:s1' })).toMatchObject({
      subcategoryId: 's1',
    });
  });

  it('manda dono, faixa de valor e pessoa; valor zero também conta', () => {
    expect(
      toListQuery({
        ...base,
        owner: 'shared',
        amountMinCents: 0,
        amountMaxCents: 50_000,
        personId: 'p1',
      }),
    ).toEqual({
      referenceMonth: '2026-12-01',
      owner: 'shared',
      amountMinCents: 0,
      amountMaxCents: 50_000,
      personId: 'p1',
    });
  });

  it('o último dia do mês', () => {
    expect(monthBounds(ReferenceMonth.of(2027, 2))).toEqual({
      from: '2027-02-01',
      to: '2027-02-28',
    });
    expect(monthBounds(ReferenceMonth.of(2026, 12))).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('ida e volta pelo endereço da página', () => {
    const filters: TransactionFilters = {
      ...base,
      period: 'dates',
      dateFrom: '2026-11-01',
      dateTo: '2026-12-31',
      accountId: 'a1',
      type: TransactionType.EXPENSE,
      search: 'mercado',
      owner: 'u1',
      category: 'category:c1',
      amountMinCents: 1_000,
      amountMaxCents: 20_000,
      personId: 'p1',
    };
    const params = filtersToParams(filters);
    expect(params).toEqual({
      periodo: 'datas',
      de: '2026-11-01',
      ate: '2026-12-31',
      conta: 'a1',
      tipo: 'expense',
      busca: 'mercado',
      dono: 'u1',
      categoria: 'category:c1',
      min: '1000',
      max: '20000',
      pessoa: 'p1',
    });
    expect(filtersFromParams((name) => params[name] ?? null, base)).toEqual(filters);
  });

  it('valor inválido no endereço fica de fora', () => {
    const params: Record<string, string> = {
      mes: '2026-13',
      tipo: 'qualquer',
      de: '10/12/2026',
      categoria: 'outra:1',
      min: '-5',
    };
    const filters = filtersFromParams((name) => params[name] ?? null, base);
    expect(filters).toEqual(base);
  });

  it('sabe se o endereço tem algum filtro', () => {
    expect(hasFilterParams(() => null)).toBe(false);
    expect(hasFilterParams((name) => (name === 'pessoa' ? 'p1' : null))).toBe(true);
  });

  it('conta os filtros de "Mais filtros" ativos', () => {
    expect(extraFilterCount(base)).toBe(0);
    expect(
      extraFilterCount({
        ...base,
        period: 'dates',
        category: 'category:c1',
        search: 'mercado',
        amountMaxCents: 100,
        personId: 'p1',
        owner: 'shared',
        accountId: 'a1',
      }),
    ).toBe(5);
  });
});
