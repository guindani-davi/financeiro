import type { AllowanceVersion, BudgetLine, BudgetMode, UpcomingBill } from '@financeiro/shared';
import type { AuditStamp } from '../../common/models/audit-stamp.js';
import type { AllowanceSpendingRow } from '../policies/allowances.js';
import type { BudgetOccurrence, BudgetOverride, BudgetTotalRow } from '../policies/budget-month.js';

export abstract class IBudgetRepository {
  /** Todas as versões das mesadas, de todos. */
  public abstract allowances(): Promise<AllowanceVersion[]>;

  /** Nova versão, ou substitui a do mesmo mês. */
  public abstract saveAllowance(
    id: string,
    version: AllowanceVersion,
    audit: AuditStamp,
  ): Promise<void>;

  /** `get_allowance_spending` (a privacidade fica no serviço). */
  public abstract allowanceSpending(
    fromMonth: string,
    toMonth: string,
  ): Promise<AllowanceSpendingRow[]>;

  /** Meses em modo Emergência no intervalo. */
  public abstract emergencyMonths(fromMonth: string, toMonth: string): Promise<Set<string>>;

  /** Todas as versões de todas as linhas. */
  public abstract lines(): Promise<BudgetLine[]>;

  public abstract overrides(referenceMonth: string): Promise<BudgetOverride[]>;

  /** Sem linha = normal. */
  public abstract mode(referenceMonth: string): Promise<BudgetMode>;

  /** `get_month_totals`: por subcategoria e dono da conta (a privacidade fica no serviço). */
  public abstract monthTotals(referenceMonth: string): Promise<BudgetTotalRow[]>;

  /** Importadas de despesa ainda sem itens, de todos (`get_unclassified_totals`). */
  public abstract unclassifiedExpenseCents(referenceMonth: string): Promise<number>;

  /** Gera as ocorrências do mês, se faltarem, e devolve as do mês. */
  public abstract occurrences(
    referenceMonth: string,
    audit: AuditStamp,
  ): Promise<BudgetOccurrence[]>;

  /** Contas da casa de despesa ainda previstas com vencimento até `dueBy` (inclui atrasadas). */
  public abstract openBillsDueBy(dueBy: string, today: string): Promise<UpcomingBill[]>;

  /** Nova versão, ou substitui a do mesmo mês. */
  public abstract saveLine(id: string, line: BudgetLine, audit: AuditStamp): Promise<void>;

  public abstract saveOverride(
    id: string,
    referenceMonth: string,
    override: BudgetOverride,
    audit: AuditStamp,
  ): Promise<void>;

  public abstract deleteOverride(referenceMonth: string, categoryId: string): Promise<void>;

  public abstract setMode(
    id: string,
    referenceMonth: string,
    mode: BudgetMode,
    audit: AuditStamp,
  ): Promise<void>;
}
