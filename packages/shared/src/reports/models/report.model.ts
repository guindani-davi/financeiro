import type { CategoryTotal } from '../../dashboard/models/month-dashboard.model.js';

/** Receitas, despesas e saldo de um mês do relatório (UC-61, G36). */
export interface ReportMonthTotals {
  /** `AAAA-MM-01`. */
  referenceMonth: string;
  incomeCents: number;
  expenseCents: number;
  /** Receitas − despesas. */
  balanceCents: number;
}

/** Uma linha ao longo dos meses: categoria de despesa ou fonte de receita. */
export interface ReportSeries {
  /** Id da categoria/subcategoria, ou `private:{dono}` na linha da mesada do outro. */
  key: string;
  name: string;
  totalCents: number;
  /** Um valor por mês de `months`, na mesma ordem. */
  monthly: number[];
  /** A mesada (ou a receita privada) do outro, numa linha só (G37). */
  isPrivateSummary: boolean;
}

/** Fonte de receita: a subcategoria (ou a receita privada do outro), com a parte em benefício. */
export interface IncomeSource extends ReportSeries {
  /** Parte que entrou em conta de benefício (Caju, UC-45). */
  benefitCents: number;
}

/** Relatórios do período (UC-61), já com a privacidade e os filtros aplicados. */
export interface PeriodReport {
  /** `AAAA-MM-01`. */
  from: string;
  to: string;
  /** Todos os meses do período, do mais antigo ao mais recente (com zero se vazio). */
  months: string[];
  totals: ReportMonthTotals[];
  /** Despesas por categoria no período, da maior para a menor, com as subcategorias. */
  expenseCategories: CategoryTotal[];
  /** Cada categoria de despesa mês a mês (mesma ordem de `expenseCategories`). */
  expenseSeries: ReportSeries[];
  /** Receitas por fonte no período, da maior para a menor. */
  incomeSources: IncomeSource[];
}
