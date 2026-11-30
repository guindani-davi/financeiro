import {
  CategoryKind,
  type CategoryTotal,
  type IncomeSource,
  type PeriodReport,
  REPORT_SHARED_OWNER,
  type ReportSeries,
} from '@financeiro/shared';
import type {
  AllowancePrivacyPolicy,
  MonthTotalRow,
} from '../../transactions/policies/allowance-privacy.policy.js';

/** Linha de `get_report_totals`, já com a parte em benefício separada. */
export interface ReportRow extends MonthTotalRow {
  readonly referenceMonth: string;
  readonly kind: CategoryKind;
  readonly accountId: string;
}

export interface PeriodReportInput {
  readonly from: string;
  readonly to: string;
  readonly rows: readonly ReportRow[];
  readonly viewerId: string;
  /** Usuário ou `shared` (G38). */
  readonly ownerId?: string;
  readonly accountId?: string;
  readonly privacy: AllowancePrivacyPolicy;
  /** "Mesada — Josy" / "Privado — Josy" (G37). */
  readonly privateLabel: (kind: CategoryKind, ownerId: string) => string;
}

/** Todos os meses de `from` a `to` (`AAAA-MM-01`). */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (cursor <= end) {
    months.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

/**
 * Relatórios do período (UC-61): aplica os filtros (G38) e a privacidade (G37) e monta os
 * totais por mês, as despesas por categoria e as receitas por fonte, com os meses vazios em zero.
 */
export function periodReport(input: PeriodReportInput): PeriodReport {
  const months = monthsBetween(input.from, input.to);
  const isOthersPrivate = (row: ReportRow) =>
    row.isPrivate && row.ownerId !== null && row.ownerId !== input.viewerId;
  const rows = input.rows.filter(
    (row) =>
      (input.ownerId === undefined ||
        (input.ownerId === REPORT_SHARED_OWNER
          ? row.ownerId === null
          : row.ownerId === input.ownerId)) &&
      // Filtrar por conta revelaria onde o outro gastou a mesada: a linha dele sai (G37).
      (input.accountId === undefined ||
        (row.accountId === input.accountId && !isOthersPrivate(row))),
  );

  const group = (kind: CategoryKind, subset: readonly ReportRow[]) =>
    input.privacy.groupMonthTotals(
      subset.filter((row) => row.kind === kind),
      input.viewerId,
      (ownerId) => input.privateLabel(kind, ownerId),
    );
  const sum = (list: readonly { totalCents: number }[]) =>
    list.reduce((total, item) => total + item.totalCents, 0);
  const byMonth = months.map((month) => rows.filter((row) => row.referenceMonth === month));

  const expenseCategories = group(CategoryKind.EXPENSE, rows);
  const expenseByMonth = byMonth.map((monthRows) => group(CategoryKind.EXPENSE, monthRows));
  const categoryKey = (category: CategoryTotal) =>
    category.categoryId ?? `private:${category.name}`;
  const expenseSeries: ReportSeries[] = expenseCategories.map((category) => ({
    key: categoryKey(category),
    name: category.name,
    totalCents: category.totalCents,
    monthly: expenseByMonth.map(
      (list) => list.find((item) => categoryKey(item) === categoryKey(category))?.totalCents ?? 0,
    ),
    isPrivateSummary: category.isPrivateSummary,
  }));

  const sources = (categories: readonly CategoryTotal[]) =>
    categories.flatMap((category) =>
      category.isPrivateSummary
        ? [
            {
              key: `private:${category.name}`,
              name: category.name,
              totalCents: category.totalCents,
              benefitCents: category.benefitCents,
              isPrivateSummary: true,
            },
          ]
        : category.subcategories.map((subcategory) => ({
            key: subcategory.subcategoryId,
            name: subcategory.name,
            totalCents: subcategory.totalCents,
            benefitCents: 0,
            isPrivateSummary: false,
          })),
    );
  const incomeRows = rows.filter((row) => row.kind === CategoryKind.INCOME);
  const benefitOf = (key: string) =>
    incomeRows
      .filter((row) => row.subcategoryId === key)
      .reduce((total, row) => total + row.benefitCents, 0);
  const incomeByMonth = byMonth.map((monthRows) => sources(group(CategoryKind.INCOME, monthRows)));
  const incomeSources: IncomeSource[] = sources(group(CategoryKind.INCOME, rows))
    .map((source) => ({
      ...source,
      benefitCents: source.isPrivateSummary ? source.benefitCents : benefitOf(source.key),
      monthly: incomeByMonth.map(
        (list) => list.find((item) => item.key === source.key)?.totalCents ?? 0,
      ),
    }))
    .sort((a, b) => b.totalCents - a.totalCents);

  return {
    from: input.from,
    to: input.to,
    months,
    totals: months.map((month, index) => {
      const expenseCents = sum(expenseByMonth[index]!);
      const incomeCents = sum(incomeByMonth[index]!);
      return {
        referenceMonth: month,
        incomeCents,
        expenseCents,
        balanceCents: incomeCents - expenseCents,
      };
    }),
    expenseCategories,
    expenseSeries,
    incomeSources,
  };
}
