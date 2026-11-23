/** De onde veio a transação. */
export enum TransactionSource {
  MANUAL = 'manual',
  OPEN_FINANCE = 'open_finance',
}

/** Situação no banco. Manuais são sempre `posted`; `canceled` não aparece em lista nem saldo. */
export enum BankStatus {
  POSTED = 'posted',
  PENDING = 'pending',
  CANCELED = 'canceled',
}

/** `pending` = importada e ainda não revisada: só o dono da conta vê (G13). */
export enum ReviewStatus {
  REVIEWED = 'reviewed',
  PENDING = 'pending',
}
