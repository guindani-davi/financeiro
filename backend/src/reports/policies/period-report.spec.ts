import { CategoryKind, REPORT_SHARED_OWNER } from '@financeiro/shared';
import { AllowancePrivacyPolicy } from '../../transactions/policies/allowance-privacy.policy.js';
import { monthsBetween, periodReport, type ReportRow } from './period-report.js';

const row = (overrides: Partial<ReportRow>): ReportRow => ({
  referenceMonth: '2026-10-01',
  kind: CategoryKind.EXPENSE,
  categoryId: 'food',
  categoryName: 'Alimentação',
  categoryOrder: 1,
  subcategoryId: 'market',
  subcategoryName: 'Mercado',
  subcategoryOrder: 1,
  isPrivate: false,
  ownerId: null,
  accountId: 'shared-acc',
  totalCents: 10_000,
  benefitCents: 0,
  ...overrides,
});

const rows: ReportRow[] = [
  row({}),
  row({ referenceMonth: '2026-11-01', totalCents: 20_000, ownerId: 'me', accountId: 'my-acc' }),
  // Mesada da Josy em outubro, na conta dela.
  row({
    categoryId: 'allowance',
    categoryName: 'Mesada',
    subcategoryId: 'basic',
    subcategoryName: 'Mesada básica',
    isPrivate: true,
    ownerId: 'partner',
    accountId: 'partner-acc',
    totalCents: 5_000,
  }),
  row({
    kind: CategoryKind.INCOME,
    categoryId: 'salary',
    categoryName: 'Salário',
    subcategoryId: 'salary-me',
    subcategoryName: 'Salário Davi',
    ownerId: 'me',
    accountId: 'my-acc',
    totalCents: 500_000,
  }),
  row({
    kind: CategoryKind.INCOME,
    referenceMonth: '2026-11-01',
    categoryId: 'benefits',
    categoryName: 'Benefícios',
    subcategoryId: 'caju',
    subcategoryName: 'Caju',
    ownerId: 'partner',
    accountId: 'caju-acc',
    totalCents: 80_000,
    benefitCents: 80_000,
  }),
];

const report = (overrides: { ownerId?: string; accountId?: string } = {}) =>
  periodReport({
    from: '2026-09-01',
    to: '2026-11-01',
    rows,
    viewerId: 'me',
    privacy: new AllowancePrivacyPolicy(),
    privateLabel: (kind, ownerId) =>
      `${kind === CategoryKind.EXPENSE ? 'Mesada' : 'Privado'} — ${ownerId === 'partner' ? 'Josy' : ownerId}`,
    ...overrides,
  });

describe('periodReport', () => {
  it('meses do período, inclusive os vazios', () => {
    expect(monthsBetween('2026-11-01', '2027-02-01')).toEqual([
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
      '2027-02-01',
    ]);
    expect(report().totals).toEqual([
      { referenceMonth: '2026-09-01', incomeCents: 0, expenseCents: 0, balanceCents: 0 },
      {
        referenceMonth: '2026-10-01',
        incomeCents: 500_000,
        expenseCents: 15_000,
        balanceCents: 485_000,
      },
      {
        referenceMonth: '2026-11-01',
        incomeCents: 80_000,
        expenseCents: 20_000,
        balanceCents: 60_000,
      },
    ]);
  });

  it('despesas por categoria no período e mês a mês; a mesada da Josy numa linha só (G37)', () => {
    const data = report();
    expect(data.expenseCategories.map((category) => [category.name, category.totalCents])).toEqual([
      ['Alimentação', 30_000],
      ['Mesada — Josy', 5_000],
    ]);
    expect(data.expenseSeries).toEqual([
      {
        key: 'food',
        name: 'Alimentação',
        totalCents: 30_000,
        monthly: [0, 10_000, 20_000],
        isPrivateSummary: false,
      },
      {
        key: 'private:Mesada — Josy',
        name: 'Mesada — Josy',
        totalCents: 5_000,
        monthly: [0, 5_000, 0],
        isPrivateSummary: true,
      },
    ]);
  });

  it('receitas por fonte, com a parte em benefício', () => {
    expect(report().incomeSources).toEqual([
      expect.objectContaining({
        name: 'Salário Davi',
        totalCents: 500_000,
        benefitCents: 0,
        monthly: [0, 500_000, 0],
      }),
      expect.objectContaining({
        name: 'Caju',
        totalCents: 80_000,
        benefitCents: 80_000,
        monthly: [0, 0, 80_000],
      }),
    ]);
  });

  it('filtro de pessoa pelo dono da conta e de conta; com conta, a mesada do outro sai (G38, G37)', () => {
    expect(report({ ownerId: REPORT_SHARED_OWNER }).expenseCategories).toEqual([
      expect.objectContaining({ name: 'Alimentação', totalCents: 10_000 }),
    ]);
    expect(report({ ownerId: 'partner' }).expenseCategories).toEqual([
      expect.objectContaining({ name: 'Mesada — Josy', totalCents: 5_000 }),
    ]);
    expect(report({ accountId: 'partner-acc' }).expenseCategories).toEqual([]);
    expect(report({ accountId: 'my-acc' }).totals[2]).toMatchObject({ expenseCents: 20_000 });
  });
});
