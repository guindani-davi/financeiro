import type { CategoryKind } from '@financeiro/shared';
import type { MonthTotalRow } from '../../transactions/policies/allowance-privacy.policy.js';

export interface KindedMonthTotalRow extends MonthTotalRow {
  readonly kind: CategoryKind;
}

/** Partes das pessoas ainda em aberto: da competência e das anteriores (UC-60). */
export interface MonthReceivablesRow {
  readonly monthOpenCents: number;
  readonly overdueOpenCents: number;
}

export abstract class IDashboardRepository {
  /** Totais de despesa e receita da competência, por subcategoria e dono da conta. */
  public abstract monthTotals(referenceMonth: string): Promise<KindedMonthTotalRow[]>;

  /** O que as pessoas devem das partes da competência e das anteriores, em aberto. */
  public abstract monthReceivables(referenceMonth: string): Promise<MonthReceivablesRow>;
}
