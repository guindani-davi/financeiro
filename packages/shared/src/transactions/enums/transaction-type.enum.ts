/**
 * Tipos de transação. Os da fase 2 chegam do banco (sugeridos pelo `operationType` do Pluggy):
 * pagamento de fatura, aplicação e resgate de investimento e estorno.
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

/** Tipos lançados pelo formulário de transação (a transferência tem o seu, na fase 1, PR 5). */
export type ManualTransactionType =
  TransactionType.EXPENSE | TransactionType.INCOME | TransactionType.ADJUSTMENT;

/** Tipos que uma transação importada pode receber na revisão (UC-23). */
export type ReviewTransactionType = Exclude<
  TransactionType,
  TransactionType.TRANSFER | TransactionType.ADJUSTMENT
>;

export const REVIEW_TRANSACTION_TYPES: readonly ReviewTransactionType[] = [
  TransactionType.EXPENSE,
  TransactionType.INCOME,
  TransactionType.CARD_BILL_PAYMENT,
  TransactionType.INVESTMENT_DEPOSIT,
  TransactionType.INVESTMENT_WITHDRAWAL,
  TransactionType.REFUND,
];

/** Sentido de um ajuste de saldo. */
export enum AdjustmentDirection {
  INCREASE = 'increase',
  DECREASE = 'decrease',
}
