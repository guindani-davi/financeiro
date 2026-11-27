import {
  BudgetMode,
  BudgetScope,
  BudgetSource,
  Category,
  CategoryKind,
  OccurrenceStatus,
  Subcategory,
} from '@financeiro/shared';
import {
  type BudgetMonthInput,
  type BudgetTotalRow,
  budgetMonth,
  vigentLine,
} from './budget-month.js';

const AT = '2026-11-01T00:00:00Z';
const sub = (id: string, categoryId: string, name: string, isPrivate = false, order = 1) =>
  new Subcategory(id, categoryId, name, isPrivate, false, order, null, AT);

const HOUSING = new Category('cat-house', CategoryKind.EXPENSE, 'Moradia', 1, null, AT, [
  sub('sub-light', 'cat-house', 'Luz', false, 1),
  sub('sub-net', 'cat-house', 'Internet', false, 2),
]);
const ALLOWANCE = new Category('cat-allow', CategoryKind.EXPENSE, 'Mesada', 2, null, AT, [
  sub('sub-basic', 'cat-allow', 'Mesada básica', true),
]);
const SALARY = new Category('cat-salary', CategoryKind.INCOME, 'Salário', 1, null, AT, [
  sub('sub-salary', 'cat-salary', 'Salário Davi'),
]);

const row = (overrides: Partial<BudgetTotalRow>): BudgetTotalRow => ({
  kind: CategoryKind.EXPENSE,
  categoryId: 'cat-house',
  categoryName: 'Moradia',
  categoryOrder: 1,
  subcategoryId: 'sub-light',
  subcategoryName: 'Luz',
  subcategoryOrder: 1,
  isPrivate: false,
  ownerId: null,
  benefitCents: 0,
  totalCents: 0,
  ...overrides,
});

const input = (overrides: Partial<BudgetMonthInput> = {}): BudgetMonthInput => ({
  referenceMonth: '2026-11-01',
  mode: BudgetMode.NORMAL,
  viewerId: 'me',
  categories: [HOUSING, ALLOWANCE, SALARY],
  lines: [
    {
      categoryId: 'cat-house',
      validFrom: '2026-10-01',
      amountCents: 50_000,
      emergencyAmountCents: 40_000,
    },
    {
      categoryId: 'cat-house',
      validFrom: '2026-12-01',
      amountCents: 60_000,
      emergencyAmountCents: 45_000,
    },
  ],
  overrides: [],
  totals: [
    row({ totalCents: 18_000 }),
    row({
      subcategoryId: 'sub-net',
      subcategoryName: 'Internet',
      subcategoryOrder: 2,
      totalCents: 10_000,
    }),
    row({
      categoryId: 'cat-allow',
      categoryName: 'Mesada',
      subcategoryId: 'sub-basic',
      subcategoryName: 'Mesada básica',
      isPrivate: true,
      ownerId: 'partner',
      totalCents: 7_000,
    }),
    row({
      kind: CategoryKind.INCOME,
      categoryId: 'cat-salary',
      subcategoryId: 'sub-salary',
      totalCents: 900_000,
    }),
  ],
  unclassifiedExpenseCents: 3_000,
  occurrences: [
    {
      subcategoryId: 'sub-light',
      kind: CategoryKind.EXPENSE,
      status: OccurrenceStatus.EXPECTED,
      expectedAmountCents: 5_000,
      isEssential: true,
    },
    {
      subcategoryId: 'sub-net',
      kind: CategoryKind.EXPENSE,
      status: OccurrenceStatus.EXPECTED,
      expectedAmountCents: 2_000,
      isEssential: false,
    },
    {
      subcategoryId: 'sub-net',
      kind: CategoryKind.EXPENSE,
      status: OccurrenceStatus.EXPECTED,
      expectedAmountCents: null,
      isEssential: true,
    },
    {
      subcategoryId: 'sub-salary',
      kind: CategoryKind.INCOME,
      status: OccurrenceStatus.EXPECTED,
      expectedAmountCents: 1_000_000,
      isEssential: true,
    },
  ],
  privateLabel: (ownerId) => `Mesada — ${ownerId}`,
  allowanceBudget: null,
  ...overrides,
});

describe('budgetMonth', () => {
  it('escolhe a versão vigente (G16)', () => {
    const lines = input().lines;
    expect(vigentLine(lines, 'cat-house', '2026-11-01')?.amountCents).toBe(50_000);
    expect(vigentLine(lines, 'cat-house', '2027-01-01')?.amountCents).toBe(60_000);
    expect(vigentLine(lines, 'cat-house', '2026-09-01')).toBeNull();
  });

  it('orçado, realizado, a pagar e saldo no modo normal', () => {
    const month = budgetMonth(input());
    const housing = month.categories.find((item) => item.categoryId === 'cat-house')!;
    expect(housing).toMatchObject({
      source: BudgetSource.LINE,
      budgetedCents: 50_000,
      realizedCents: 28_000,
      pendingCents: 7_000,
      pendingToInformCount: 1,
      cutCents: 0,
      balanceCents: 15_000,
    });
    expect(month.unclassifiedCents).toBe(3_000);
    expect(month.totals).toEqual({
      budgetedCents: 50_000,
      realizedCents: 35_000,
      pendingCents: 7_000,
      budgetedRealizedCents: 28_000,
      budgetedPendingCents: 7_000,
    });
    expect(month.incomes).toEqual([
      {
        categoryId: 'cat-salary',
        name: 'Salário',
        expectedCents: 1_000_000,
        receivedCents: 900_000,
      },
    ]);
  });

  it('benefícios: composição no total e só o bolso no escopo bolso (UC-45)', () => {
    const totals = [row({ totalCents: 18_000, benefitCents: 12_000 })];
    const total = budgetMonth(input({ totals }));
    expect(total.scope).toBe(BudgetScope.TOTAL);
    expect(total.categories.find((item) => item.categoryId === 'cat-house')).toMatchObject({
      realizedCents: 18_000,
      benefitRealizedCents: 12_000,
    });

    const pocket = budgetMonth(input({ totals, scope: BudgetScope.POCKET }));
    expect(pocket.categories.find((item) => item.categoryId === 'cat-house')).toMatchObject({
      realizedCents: 6_000,
      benefitRealizedCents: 0,
    });
  });

  it('modo Emergência: valor em emergência e contas não essenciais "a cortar"', () => {
    const housing = budgetMonth(input({ mode: BudgetMode.EMERGENCY })).categories[0]!;
    expect(housing).toMatchObject({
      budgetedCents: 40_000,
      pendingCents: 5_000,
      cutCents: 2_000,
      balanceCents: 40_000 - 28_000 - 5_000,
    });
  });

  it('o ajuste do mês vale no lugar da linha', () => {
    const housing = budgetMonth(
      input({
        overrides: [{ categoryId: 'cat-house', amountCents: 70_000, emergencyAmountCents: 0 }],
      }),
    ).categories[0]!;
    expect(housing).toMatchObject({ source: BudgetSource.OVERRIDE, budgetedCents: 70_000 });
  });

  it('mesada: sem linha manual e o gasto do outro só como total (P2)', () => {
    const allowance = budgetMonth(input()).categories.find(
      (item) => item.categoryId === 'cat-allow',
    )!;
    expect(allowance).toMatchObject({
      isAllowance: true,
      source: BudgetSource.NONE,
      budgetedCents: null,
      realizedCents: 7_000,
      subcategories: [{ subcategoryId: null, name: 'Mesada — partner', realizedCents: 7_000 }],
    });
  });

  it('linha encerrada: sem orçamento a partir da versão nula', () => {
    const housing = budgetMonth(
      input({
        referenceMonth: '2027-02-01',
        lines: [
          {
            categoryId: 'cat-house',
            validFrom: '2026-10-01',
            amountCents: 50_000,
            emergencyAmountCents: 40_000,
          },
          {
            categoryId: 'cat-house',
            validFrom: '2027-01-01',
            amountCents: null,
            emergencyAmountCents: null,
          },
        ],
      }),
    ).categories[0]!;
    expect(housing).toMatchObject({
      source: BudgetSource.NONE,
      budgetedCents: null,
      balanceCents: null,
    });
  });

  it('mesada: o orçado vem da soma das mesadas', () => {
    const allowance = budgetMonth(
      input({ allowanceBudget: { amountCents: 120_000, emergencyAmountCents: 90_000 } }),
    ).categories.find((item) => item.categoryId === 'cat-allow')!;
    expect(allowance).toMatchObject({
      source: BudgetSource.ALLOWANCES,
      budgetedCents: 120_000,
      balanceCents: 120_000 - 7_000,
    });
    const emergency = budgetMonth(
      input({
        mode: BudgetMode.EMERGENCY,
        allowanceBudget: { amountCents: 120_000, emergencyAmountCents: 90_000 },
      }),
    ).categories.find((item) => item.categoryId === 'cat-allow')!;
    expect(emergency.budgetedCents).toBe(90_000);
  });
});
