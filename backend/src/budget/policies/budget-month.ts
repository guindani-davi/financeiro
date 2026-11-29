import {
  type BudgetCategoryMonth,
  type BudgetIncomeMonth,
  type BudgetLine,
  BudgetMode,
  type BudgetMonth,
  BudgetScope,
  BudgetSource,
  type BudgetSubcategoryRealized,
  type Category,
  CategoryKind,
  OccurrenceStatus,
} from '@financeiro/shared';
import type { MonthTotalRow } from '../../transactions/policies/allowance-privacy.policy.js';

export interface BudgetTotalRow extends MonthTotalRow {
  readonly kind: CategoryKind;
}

export interface BudgetOverride {
  readonly categoryId: string;
  readonly amountCents: number;
  readonly emergencyAmountCents: number;
}

/** Ocorrência do mês com o que o orçamento precisa do compromisso. */
export interface BudgetOccurrence {
  readonly subcategoryId: string;
  readonly kind: CategoryKind;
  readonly status: OccurrenceStatus;
  readonly expectedAmountCents: number | null;
  readonly isEssential: boolean;
}

export interface BudgetMonthInput {
  readonly referenceMonth: string;
  readonly mode: BudgetMode;
  /** Bolso: o realizado sem o que passou por contas de benefício (UC-45). */
  readonly scope?: BudgetScope;
  readonly viewerId: string;
  readonly categories: readonly Category[];
  /** Todas as versões (a vigente é escolhida aqui). */
  readonly lines: readonly BudgetLine[];
  readonly overrides: readonly BudgetOverride[];
  readonly totals: readonly BudgetTotalRow[];
  readonly unclassifiedExpenseCents: number;
  readonly occurrences: readonly BudgetOccurrence[];
  /** "Mesada — {nome}" da linha que junta os itens privados de outra pessoa. */
  readonly privateLabel: (ownerId: string) => string;
  /** Soma das mesadas vigentes dos dois: normal (básica + extra) e em emergência (só básica). */
  readonly allowanceBudget: {
    readonly amountCents: number;
    readonly emergencyAmountCents: number;
  } | null;
}

/** Versão vigente no mês (G16): a última com `validFrom` ≤ mês. */
export function vigentLine(
  lines: readonly BudgetLine[],
  categoryId: string,
  referenceMonth: string,
): BudgetLine | null {
  return (
    lines
      .filter((line) => line.categoryId === categoryId && line.validFrom <= referenceMonth)
      .sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0] ?? null
  );
}

/** Previsto × realizado do mês (UC-33 a UC-35). */
export function budgetMonth(rawInput: BudgetMonthInput): BudgetMonth {
  const scope = rawInput.scope ?? BudgetScope.TOTAL;
  const input: BudgetMonthInput =
    scope === BudgetScope.POCKET
      ? {
          ...rawInput,
          totals: rawInput.totals.map((row) => ({
            ...row,
            totalCents: row.totalCents - row.benefitCents,
            benefitCents: 0,
          })),
        }
      : rawInput;
  const emergency = input.mode === BudgetMode.EMERGENCY;
  const categoryOfSubcategory = new Map<string, string>();
  for (const category of input.categories) {
    for (const subcategory of category.subcategories) {
      categoryOfSubcategory.set(subcategory.id, category.id);
    }
  }

  const expenseCategories = input.categories
    .filter((category) => category.kind === CategoryKind.EXPENSE)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const categories: BudgetCategoryMonth[] = [];
  for (const category of expenseCategories) {
    const rows = input.totals.filter(
      (row) => row.kind === CategoryKind.EXPENSE && row.categoryId === category.id,
    );
    const occurrences = input.occurrences.filter(
      (item) =>
        item.kind === CategoryKind.EXPENSE &&
        item.status === OccurrenceStatus.EXPECTED &&
        categoryOfSubcategory.get(item.subcategoryId) === category.id,
    );
    const realizedCents = rows.reduce((sum, row) => sum + row.totalCents, 0);
    const benefitRealizedCents = rows.reduce((sum, row) => sum + row.benefitCents, 0);
    const isAllowance = category.subcategories.some((subcategory) => subcategory.isPrivate);

    let pendingCents = 0;
    let cutCents = 0;
    let pendingToInformCount = 0;
    for (const item of occurrences) {
      if (item.expectedAmountCents === null) {
        pendingToInformCount += 1;
      } else if (emergency && !item.isEssential) {
        cutCents += item.expectedAmountCents;
      } else {
        pendingCents += item.expectedAmountCents;
      }
    }

    // Arquivada só aparece se ainda tem movimento no mês.
    if (!category.isActive() && realizedCents === 0 && pendingCents === 0 && cutCents === 0) {
      continue;
    }

    // Mesada: o orçado é a soma das mesadas dos dois (UC-36), sem linha nem ajuste.
    const allowance = isAllowance ? input.allowanceBudget : null;
    const hasAllowance =
      allowance !== null && (allowance.amountCents > 0 || allowance.emergencyAmountCents > 0);
    const override = isAllowance
      ? undefined
      : input.overrides.find((item) => item.categoryId === category.id);
    const line = isAllowance ? null : vigentLine(input.lines, category.id, input.referenceMonth);
    const source = isAllowance
      ? hasAllowance
        ? BudgetSource.ALLOWANCES
        : BudgetSource.NONE
      : override
        ? BudgetSource.OVERRIDE
        : line && line.amountCents !== null
          ? BudgetSource.LINE
          : BudgetSource.NONE;
    const amountCents = isAllowance
      ? (allowance?.amountCents ?? null)
      : (override?.amountCents ?? line?.amountCents ?? null);
    const emergencyAmountCents = isAllowance
      ? (allowance?.emergencyAmountCents ?? null)
      : (override?.emergencyAmountCents ?? line?.emergencyAmountCents ?? null);
    const budgetedCents =
      source === BudgetSource.NONE ? null : emergency ? emergencyAmountCents : amountCents;

    categories.push({
      categoryId: category.id,
      name: category.name,
      isAllowance,
      source,
      budgetedCents,
      amountCents: source === BudgetSource.NONE ? null : amountCents,
      emergencyAmountCents: source === BudgetSource.NONE ? null : emergencyAmountCents,
      realizedCents,
      benefitRealizedCents,
      pendingCents,
      pendingToInformCount,
      cutCents,
      balanceCents: budgetedCents === null ? null : budgetedCents - realizedCents - pendingCents,
      subcategories: subcategoriesOf(rows, input.viewerId, input.privateLabel),
    });
  }

  const incomes: BudgetIncomeMonth[] = input.categories
    .filter((category) => category.kind === CategoryKind.INCOME)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((category) => ({
      categoryId: category.id,
      name: category.name,
      expectedCents: input.occurrences
        .filter(
          (item) =>
            item.kind === CategoryKind.INCOME &&
            item.status !== OccurrenceStatus.SKIPPED &&
            categoryOfSubcategory.get(item.subcategoryId) === category.id,
        )
        .reduce((sum, item) => sum + (item.expectedAmountCents ?? 0), 0),
      receivedCents: input.totals
        .filter((row) => row.kind === CategoryKind.INCOME && row.categoryId === category.id)
        .reduce((sum, row) => sum + row.totalCents, 0),
    }))
    .filter((income) => income.expectedCents > 0 || income.receivedCents > 0);

  return {
    referenceMonth: input.referenceMonth,
    mode: input.mode,
    scope,
    categories,
    unclassifiedCents: input.unclassifiedExpenseCents,
    totals: totalsOf(categories),
    incomes,
  };
}

function totalsOf(categories: readonly BudgetCategoryMonth[]): BudgetMonth['totals'] {
  const budgeted = categories.filter((item) => item.budgetedCents !== null);
  const sum = (list: readonly BudgetCategoryMonth[], pick: (item: BudgetCategoryMonth) => number) =>
    list.reduce((total, item) => total + pick(item), 0);
  return {
    budgetedCents: sum(budgeted, (item) => item.budgetedCents ?? 0),
    realizedCents: sum(categories, (item) => item.realizedCents),
    pendingCents: sum(categories, (item) => item.pendingCents),
    budgetedRealizedCents: sum(budgeted, (item) => item.realizedCents),
    budgetedPendingCents: sum(budgeted, (item) => item.pendingCents),
  };
}

/** Por subcategoria; os itens privados de outra pessoa viram uma linha só (P2). */
function subcategoriesOf(
  rows: readonly BudgetTotalRow[],
  viewerId: string,
  privateLabel: (ownerId: string) => string,
): BudgetSubcategoryRealized[] {
  const lines = new Map<string, BudgetSubcategoryRealized & { order: number }>();
  for (const row of rows) {
    const hidden = row.isPrivate && row.ownerId !== null && row.ownerId !== viewerId;
    const key = hidden ? `owner:${row.ownerId}` : row.subcategoryId;
    const current = lines.get(key) ?? {
      subcategoryId: hidden ? null : row.subcategoryId,
      name: hidden ? privateLabel(row.ownerId!) : row.subcategoryName,
      realizedCents: 0,
      order: hidden ? Number.MAX_SAFE_INTEGER : row.subcategoryOrder,
    };
    current.realizedCents += row.totalCents;
    lines.set(key, current);
  }
  return [...lines.values()]
    .sort((a, b) => a.order - b.order)
    .map(({ order: _order, ...line }) => line);
}
