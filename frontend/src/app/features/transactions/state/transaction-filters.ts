import { type ListTransactionsQuery, ReferenceMonth, TransactionType } from '@financeiro/shared';

/** Período da lista: o mês de competência (padrão) ou um intervalo pela data do lançamento. */
export type TransactionPeriod = 'month' | 'dates';

export interface TransactionFilters {
  readonly period: TransactionPeriod;
  readonly referenceMonth: ReferenceMonth;
  /** `AAAA-MM-DD`, só no período por datas. Vazio = sem limite. */
  readonly dateFrom: string;
  readonly dateTo: string;
  readonly accountId: string;
  readonly type: TransactionType | '';
  readonly search: string;
  /** Id do usuário dono da conta ou `shared` (contas do casal). */
  readonly owner: string;
  /** `category:<id>` (toda a categoria) ou `subcategory:<id>`. */
  readonly category: string;
  /** Valor do lançamento, sem sinal, em centavos. */
  readonly amountMinCents: number | null;
  readonly amountMaxCents: number | null;
  /** Pessoa (terceiro) com parte num item. */
  readonly personId: string;
}

export function defaultTransactionFilters(today = new Date()): TransactionFilters {
  return {
    period: 'month',
    referenceMonth: ReferenceMonth.fromInstant(today),
    dateFrom: '',
    dateTo: '',
    accountId: '',
    type: '',
    search: '',
    owner: '',
    category: '',
    amountMinCents: null,
    amountMaxCents: null,
    personId: '',
  };
}

/** O primeiro e o último dia do mês (`AAAA-MM-DD`). */
export function monthBounds(month: ReferenceMonth): { from: string; to: string } {
  const from = month.toIsoDate();
  const [year, monthNumber] = from.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year ?? 1970, monthNumber ?? 1, 0)).getUTCDate();
  return { from, to: `${from.slice(0, 8)}${String(lastDay).padStart(2, '0')}` };
}

/** Os filtros como a API recebe. */
export function toListQuery(filters: TransactionFilters): ListTransactionsQuery {
  const [kind, categoryId] = filters.category.split(':');
  const search = filters.search.trim();
  return {
    ...(filters.period === 'month'
      ? { referenceMonth: filters.referenceMonth.toIsoDate() }
      : {
          ...(filters.dateFrom && { dateFrom: filters.dateFrom }),
          ...(filters.dateTo && { dateTo: filters.dateTo }),
        }),
    ...(filters.accountId && { accountId: filters.accountId }),
    ...(filters.type && { type: filters.type }),
    ...(search && { search }),
    ...(filters.owner && { owner: filters.owner }),
    ...(kind === 'category' && categoryId && { categoryId }),
    ...(kind === 'subcategory' && categoryId && { subcategoryId: categoryId }),
    ...(filters.amountMinCents !== null && { amountMinCents: filters.amountMinCents }),
    ...(filters.amountMaxCents !== null && { amountMaxCents: filters.amountMaxCents }),
    ...(filters.personId && { personId: filters.personId }),
  };
}

/** Quantos filtros de "Mais filtros" estão ativos (período por datas, dono, descrição, valor, pessoa). */
export function extraFilterCount(filters: TransactionFilters): number {
  return [
    filters.period === 'dates',
    filters.owner !== '',
    filters.search.trim() !== '',
    filters.amountMinCents !== null || filters.amountMaxCents !== null,
    filters.personId !== '',
  ].filter(Boolean).length;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-\d{2}$/;
const TYPES = new Set<string>(Object.values(TransactionType));

/**
 * Os filtros no endereço da página (`?mes=2026-12&categoria=category:…`), para recarregar ou
 * compartilhar o link com a mesma lista. Só entram os filtros ativos.
 */
export function filtersToParams(filters: TransactionFilters): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters.period === 'month') {
    params['mes'] = filters.referenceMonth.toIsoDate().slice(0, 7);
  } else {
    params['periodo'] = 'datas';
    if (filters.dateFrom) params['de'] = filters.dateFrom;
    if (filters.dateTo) params['ate'] = filters.dateTo;
  }
  if (filters.accountId) params['conta'] = filters.accountId;
  if (filters.type) params['tipo'] = filters.type;
  if (filters.search.trim()) params['busca'] = filters.search.trim();
  if (filters.owner) params['dono'] = filters.owner;
  if (filters.category) params['categoria'] = filters.category;
  if (filters.amountMinCents !== null) params['min'] = String(filters.amountMinCents);
  if (filters.amountMaxCents !== null) params['max'] = String(filters.amountMaxCents);
  if (filters.personId) params['pessoa'] = filters.personId;
  return params;
}

/** O que está no endereço, por cima do padrão. Valor inválido fica de fora. */
export function filtersFromParams(
  get: (name: string) => string | null,
  fallback: TransactionFilters,
): TransactionFilters {
  const text = (name: string) => get(name)?.trim() ?? '';
  const cents = (name: string) => {
    const value = text(name);
    return /^\d+$/.test(value) ? Number(value) : null;
  };
  const date = (name: string) => (ISO_DATE.test(text(name)) ? text(name) : '');
  const month = text('mes');
  const type = text('tipo');
  const category = text('categoria');
  return {
    ...fallback,
    period: text('periodo') === 'datas' ? 'dates' : 'month',
    referenceMonth: parseMonth(month) ?? fallback.referenceMonth,
    dateFrom: date('de'),
    dateTo: date('ate'),
    accountId: text('conta'),
    type: TYPES.has(type) ? (type as TransactionType) : '',
    search: text('busca'),
    owner: text('dono'),
    category: /^(category|subcategory):.+$/.test(category) ? category : '',
    amountMinCents: cents('min'),
    amountMaxCents: cents('max'),
    personId: text('pessoa'),
  };
}

function parseMonth(month: string): ReferenceMonth | null {
  if (!ISO_MONTH.test(month)) return null;
  try {
    return ReferenceMonth.fromIsoDate(`${month}-01`);
  } catch {
    return null;
  }
}

/** Algum filtro conhecido no endereço. */
export function hasFilterParams(get: (name: string) => string | null): boolean {
  return [
    'mes',
    'periodo',
    'de',
    'ate',
    'conta',
    'tipo',
    'busca',
    'dono',
    'categoria',
    'min',
    'max',
    'pessoa',
  ].some((name) => get(name) !== null);
}
