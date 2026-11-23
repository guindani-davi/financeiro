/** Tipos da fase 1. Pagamento de fatura, investimento e estorno chegam nas fases 2, 5 e 4. */
export enum TransactionType {
  EXPENSE = 'expense',
  INCOME = 'income',
  TRANSFER = 'transfer',
  ADJUSTMENT = 'adjustment',
}

/** Tipos lançados pelo formulário de transação (a transferência tem o seu, na fase 1, PR 5). */
export type ManualTransactionType =
  TransactionType.EXPENSE | TransactionType.INCOME | TransactionType.ADJUSTMENT;

/** Sentido de um ajuste de saldo. */
export enum AdjustmentDirection {
  INCREASE = 'increase',
  DECREASE = 'decrease',
}
