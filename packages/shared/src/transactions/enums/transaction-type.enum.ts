/**
 * Tipos de transação. Pagamento de fatura, aplicação e resgate de investimento são movimentos
 * entre contas (não entram em receitas nem despesas); o reembolso é distribuído (UC-42).
 */
export enum TransactionType {
  EXPENSE = 'expense',
  INCOME = 'income',
  TRANSFER = 'transfer',
  ADJUSTMENT = 'adjustment',
  CARD_BILL_PAYMENT = 'card_bill_payment',
  INVESTMENT_DEPOSIT = 'investment_deposit',
  INVESTMENT_WITHDRAWAL = 'investment_withdrawal',
  REFUND = 'refund',
}

/**
 * Tipos lançados pelo formulário de transação (a transferência tem o seu, na fase 1, PR 5). O
 * reembolso (UC-42) entra na conta e não tem itens: os vínculos dizem para onde vai.
 */
export type ManualTransactionType =
  | TransactionType.EXPENSE
  | TransactionType.INCOME
  | TransactionType.ADJUSTMENT
  | TransactionType.REFUND;

/** Sentido de um ajuste de saldo. */
export enum AdjustmentDirection {
  INCREASE = 'increase',
  DECREASE = 'decrease',
}
