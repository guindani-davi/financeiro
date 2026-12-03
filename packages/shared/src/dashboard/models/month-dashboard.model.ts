import type { AccountType } from '../../accounts/enums/account-type.enum.js';
import type { BudgetTotals, UpcomingBill } from '../../budget/models/budget.model.js';
import type { ReserveProgress } from '../../reserves/models/reserve.model.js';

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
}

export interface AccountBalance {
  accountId: string;
  nickname: string;
  /** `null` = conta do casal. */
  ownerId: string | null;
  ownerName: string;
  type: AccountType;
  balanceCents: number;
}

/** Um cartão no Início (UC-60): o que falta pagar e a fatura que ainda não fechou. */
export interface DashboardCard {
  accountId: string;
  nickname: string;
  /** Sem os dias de fechamento e vencimento: sem faturas calculadas. */
  hasDays: boolean;
  /** Em aberto nas faturas fechadas (UC-18). */
  closedOpenCents: number;
  /** A fatura do ciclo de hoje; nula sem compras nela (as futuras ficam na tela do cartão). */
  openBill: {
    referenceMonth: string;
    closingDate: string;
    dueDate: string;
    totalCents: number;
  } | null;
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
  /** Resumo do orçamento do mês (UC-35). */
  budget: BudgetTotals;
  /** Contas da casa de despesa a vencer em até 7 dias e as atrasadas (de qualquer mês). */
  upcomingBills: UpcomingBill[];
  /** Quanto as pessoas devem ao casal, somado (UC-44). */
  receivableOpenCents: number;
  /** Receitas em contas de benefício (Caju). Renda = `incomeCents` − isto (UC-45). */
  benefitIncomeCents: number;
  /**
   * Patrimônio hoje (G35): contas correntes, de benefício e de investimento menos o que se deve
   * nos cartões (inclusive parcelas futuras) e o saldo devedor do financiamento.
   */
  netWorthCents: number;
  /** Reservas ativas, por prioridade (UC-53). */
  reserves: ReserveProgress[];
  /** Cartões ativos com o que se deve (UC-60 completo). */
  cards: DashboardCard[];
}
