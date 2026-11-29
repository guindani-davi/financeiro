import type {
  AllowanceSummary,
  AllowanceVersion,
  BudgetLine,
  SaveAllowanceBody,
  BudgetMonth,
  BudgetScope,
  BudgetTotals,
  SaveBudgetLineBody,
  SaveBudgetOverrideBody,
  SetBudgetModeBody,
  UpcomingBill,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Resumo do planejamento para o Início. */
export interface PlanningSummary {
  readonly budget: BudgetTotals;
  readonly upcomingBills: UpcomingBill[];
}

/**
 * Orçamento, modo do mês e previsto × realizado (UC-33 a UC-35). Do casal (G15): os dois veem e
 * alteram. Cada gravação define o valor inteiro (versão, ajuste ou modo), sem mesclar campos: a
 * última vale, e o log guarda as anteriores.
 */
export abstract class IBudgetService {
  public abstract getMonth(
    referenceMonth: string,
    context: RequestContext,
    scope?: BudgetScope,
  ): Promise<BudgetMonth>;

  public abstract lines(): Promise<BudgetLine[]>;

  /** Mesadas (UC-36): versões de todos. */
  public abstract allowances(): Promise<AllowanceVersion[]>;

  /** Os dois alteram os valores de qualquer um (decisão de 2026-11-26), com auditoria. */
  public abstract saveAllowance(body: SaveAllowanceBody, context: RequestContext): Promise<void>;

  /** Mesada de cada um no mês, com sobra e acumulado; da outra pessoa, só totais (P2). */
  public abstract allowanceSummary(
    referenceMonth: string,
    context: RequestContext,
  ): Promise<AllowanceSummary>;

  public abstract saveLine(body: SaveBudgetLineBody, context: RequestContext): Promise<void>;

  public abstract saveOverride(
    referenceMonth: string,
    categoryId: string,
    body: SaveBudgetOverrideBody,
    context: RequestContext,
  ): Promise<void>;

  public abstract deleteOverride(referenceMonth: string, categoryId: string): Promise<void>;

  public abstract setMode(
    referenceMonth: string,
    body: SetBudgetModeBody,
    context: RequestContext,
  ): Promise<void>;

  public abstract summary(
    referenceMonth: string,
    context: RequestContext,
  ): Promise<PlanningSummary>;
}
