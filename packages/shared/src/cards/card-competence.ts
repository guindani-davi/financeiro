import { addMonthsToDate } from './card-cycle.js';

/**
 * Em que mês as compras dos cartões de uma pessoa contam (UC-18). Cada um escolhe em
 * Configurações › Cartões; o cartão do casal usa sempre o mês do vencimento.
 */
export enum CardCompetence {
  /** No mês do vencimento da fatura: quem paga a fatura com o salário do mês seguinte às compras. */
  DUE_MONTH = 'due_month',
  /** No mês anterior ao vencimento: quem paga a fatura com o salário do mês das compras. */
  MONTH_BEFORE_DUE = 'month_before_due',
}

export interface CardCompetenceSetting {
  readonly mode: CardCompetence;
}

export type SaveCardCompetenceBody = CardCompetenceSetting;

/** Competência (`AAAA-MM-01`) das compras da fatura que vence em `billMonth`. */
export function cardCompetenceMonth(billMonth: string, mode: CardCompetence): string {
  return mode === CardCompetence.MONTH_BEFORE_DUE ? addMonthsToDate(billMonth, -1) : billMonth;
}
