import type { BudgetTotals, UpcomingBill } from '../../budget/models/budget.model.js';

/** Total de uma subcategoria no mês, em centavos (sempre positivo). */
export interface SubcategoryTotal {
  subcategoryId: string;
  name: string;
  totalCents: number;
}

/**
 * Total de uma categoria no mês. A mesada (itens privados) de outro usuário vem como uma linha
 * só, "Mesada — {nome}", sem `categoryId` e sem subcategorias (P2).
 */
export interface CategoryTotal {
  categoryId: string | null;
  name: string;
  totalCents: number;
  /** Parte do total que passou por contas de benefício (Caju); o resto é do bolso (UC-45). */
  benefitCents: number;
  subcategories: SubcategoryTotal[];
  /** Linha que junta os itens privados de outro usuário. */
  isPrivateSummary: boolean;
  /** Linha "A classificar": importadas ainda sem itens, por dono da conta (16.4). */
  isUnclassified: boolean;
}

export interface AccountBalance {
  accountId: string;
  nickname: string;
  /** `null` = conta do casal. */
  ownerId: string | null;
  ownerName: string;
  balanceCents: number;
}

/** Painel do mês, versão simples (UC-60), por competência. */
export interface MonthDashboard {
  /** `AAAA-MM-01`. */
  referenceMonth: string;
  incomeCents: number;
  expenseCents: number;
  /** Receitas − despesas. */
  balanceCents: number;
  /** Do maior para o menor. A soma é `expenseCents`. */
  expenseCategories: CategoryTotal[];
  /** Do maior para o menor. A soma é `incomeCents`. */
  incomeCategories: CategoryTotal[];
  /** Contas ativas com o saldo atual. */
  accounts: AccountBalance[];
  /** Transações importadas de quem vê, ainda não revisadas (todos os meses). */
  reviewPendingCount: number;
  /** Resumo do orçamento do mês (UC-35). */
  budget: BudgetTotals;
  /** Contas da casa de despesa a vencer em até 7 dias e as atrasadas (de qualquer mês). */
  upcomingBills: UpcomingBill[];
  /** Quanto as pessoas devem ao casal, somado (UC-44). */
  receivableOpenCents: number;
  /** Receitas em contas de benefício (Caju). Renda = `incomeCents` − isto (UC-45). */
  benefitIncomeCents: number;
}
