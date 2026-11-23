import type { CategoryKind } from '@financeiro/shared';
import type { MonthTotalRow } from '../../transactions/policies/allowance-privacy.policy.js';

export interface KindedMonthTotalRow extends MonthTotalRow {
  readonly kind: CategoryKind;
}

/** Importadas ainda sem itens, por tipo e dono da conta (`get_unclassified_totals`). */
export interface UnclassifiedTotalRow {
  readonly kind: CategoryKind;
  readonly ownerId: string | null;
  readonly totalCents: number;
}

export abstract class IDashboardRepository {
  /** Totais de despesa e receita da competência, por subcategoria e dono da conta. */
  public abstract monthTotals(referenceMonth: string): Promise<KindedMonthTotalRow[]>;

  public abstract unclassifiedTotals(referenceMonth: string): Promise<UnclassifiedTotalRow[]>;

  /** Importadas não revisadas nas contas do usuário (a caixa de entrada dele). */
  public abstract reviewPendingCount(userId: string): Promise<number>;
}
