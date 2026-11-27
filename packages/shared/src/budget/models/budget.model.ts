/** Modo do mês (UC-34). */
export enum BudgetMode {
  NORMAL = 'normal',
  EMERGENCY = 'emergency',
}

/** De onde vem o orçado da categoria no mês. */
export enum BudgetSource {
  /** A versão vigente da linha (G16). */
  LINE = 'line',
  /** O ajuste só deste mês. */
  OVERRIDE = 'override',
  /** Soma das mesadas (UC-36; chega no PR 5). */
  ALLOWANCES = 'allowances',
  /** Sem orçamento. */
  NONE = 'none',
}

/** Versão de uma linha do orçamento. Valores `null` = sem orçamento a partir de `validFrom`. */
export interface BudgetLine {
  categoryId: string;
  /** `AAAA-MM-01`. */
  validFrom: string;
  amountCents: number | null;
  emergencyAmountCents: number | null;
}

/** Realizado de uma subcategoria; a mesada do outro vem como uma linha só (P2). */
export interface BudgetSubcategoryRealized {
  /** `null` na linha que junta a mesada de outra pessoa. */
  subcategoryId: string | null;
  name: string;
  realizedCents: number;
}

/** Uma categoria de despesa no mês (UC-35). */
export interface BudgetCategoryMonth {
  categoryId: string;
  name: string;
  /** Categoria da mesada: o orçado vem das mesadas, sem linha manual. */
  isAllowance: boolean;
  source: BudgetSource;
  /** Orçado conforme o modo; `null` = sem orçamento. */
  budgetedCents: number | null;
  /** Os dois valores que valem no mês (linha ou ajuste), para editar. */
  amountCents: number | null;
  emergencyAmountCents: number | null;
  /** Itens de despesa da categoria com competência no mês (positivo). */
  realizedCents: number;
  /** Parte do realizado paga com contas de benefício (0 no escopo bolso). */
  benefitRealizedCents: number;
  /** Contas da casa ainda previstas no mês (no modo Emergência, só as essenciais). */
  pendingCents: number;
  /** Previstas sem valor ("a informar"): não somam em `pendingCents`. */
  pendingToInformCount: number;
  /** No modo Emergência: contas não essenciais ainda previstas ("a cortar"). */
  cutCents: number;
  /** Orçado − realizado − a pagar; `null` sem orçamento. */
  balanceCents: number | null;
  subcategories: BudgetSubcategoryRealized[];
}

/** Receitas previstas (contas da casa de receita) × recebidas, por categoria. */
export interface BudgetIncomeMonth {
  categoryId: string;
  name: string;
  expectedCents: number;
  receivedCents: number;
}

export interface BudgetTotals {
  /** Soma do orçado das categorias com orçamento. */
  budgetedCents: number;
  /** Realizado e a pagar de todas as categorias de despesa. */
  realizedCents: number;
  pendingCents: number;
  /** Realizado e a pagar só das categorias com orçamento (para comparar com o orçado). */
  budgetedRealizedCents: number;
  budgetedPendingCents: number;
}

/** Como o orçamento é visto (UC-45): tudo, ou só o que sai do bolso (sem contas de benefício). */
export enum BudgetScope {
  TOTAL = 'total',
  POCKET = 'pocket',
}

/** Orçamento e previsto × realizado de um mês (UC-35). */
export interface BudgetMonth {
  /** `AAAA-MM-01`. */
  referenceMonth: string;
  mode: BudgetMode;
  scope: BudgetScope;
  /** Despesas por categoria, na ordem das categorias. */
  categories: BudgetCategoryMonth[];
  /** Importadas de despesa ainda sem itens (de todos): ficam fora das categorias. */
  unclassifiedCents: number;
  totals: BudgetTotals;
  incomes: BudgetIncomeMonth[];
}

/** Conta da casa aberta para o Início (a vencer em até 7 dias ou atrasada). */
export interface UpcomingBill {
  occurrenceId: string;
  name: string;
  dueDate: string;
  /** `null` = a informar. */
  expectedAmountCents: number | null;
  isOverdue: boolean;
}
