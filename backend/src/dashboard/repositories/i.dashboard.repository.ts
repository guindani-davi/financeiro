import type { CategoryKind } from '@financeiro/shared';
import type { MonthTotalRow } from '../../transactions/policies/allowance-privacy.policy.js';

export interface KindedMonthTotalRow extends MonthTotalRow {
  readonly kind: CategoryKind;
}

export abstract class IDashboardRepository {
  /** Totais de despesa e receita da competência, por subcategoria e dono da conta. */
  public abstract monthTotals(referenceMonth: string): Promise<KindedMonthTotalRow[]>;
}
