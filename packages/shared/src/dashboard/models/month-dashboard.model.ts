import type { ReserveProgress } from '../../reserves/models/reserve.model.js';

/** Total de uma subcategoria no mês, em centavos (sempre positivo). */
export interface SubcategoryTotal {
  subcategoryId: string;
  name: string;
  totalCents: number;
  /** Parte do total que passou por contas de benefício (Caju). */
  benefitCents: number;
  /** Ordem da subcategoria na categoria (a das Configurações). */
  order: number;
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
  /** Ordem da categoria (a das Configurações); a linha privada vem por último. */
  order: number;
}

/** O que as pessoas devem ao casal, visto do mês (UC-60, UC-44). */
export interface DashboardReceivables {
  /** Partes dos lançamentos da competência ainda em aberto. */
  monthOpenCents: number;
  /** Partes de competências anteriores ainda em aberto. */
  overdueOpenCents: number;
  /** Tudo o que está em aberto, de qualquer mês, já abatido o crédito das pessoas. */
  totalOpenCents: number;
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
  /**
   * O que as pessoas devem (UC-44). As despesas acima já tiram as partes delas: o saldo real do
   * mês é `balanceCents − receivables.monthOpenCents`.
   */
  receivables: DashboardReceivables;
  /** Receitas em contas de benefício (Caju). Renda = `incomeCents` − isto (UC-45). */
  benefitIncomeCents: number;
  /**
   * Patrimônio hoje (G35): contas correntes, de benefício e de investimento menos o que se deve
   * nos cartões (inclusive parcelas futuras) e o saldo devedor do financiamento.
   */
  netWorthCents: number;
  /** Reservas ativas, por prioridade (UC-53). */
  reserves: ReserveProgress[];
}
