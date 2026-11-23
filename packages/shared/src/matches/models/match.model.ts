import type { Transaction } from '../../transactions/models/transaction.model.js';

/** Tipos de casamento sugeridos (UC-25). */
export enum MatchKind {
  /** Saída e entrada entre contas conectadas: vira uma transferência. */
  TRANSFER = 'transfer',
  /** Saída da conta corrente e crédito no cartão: viram um pagamento de fatura ligado. */
  CARD_BILL_PAYMENT = 'card_bill_payment',
  /** Importada e o lançamento manual da mesma compra: a importada herda o que foi lançado. */
  MANUAL_DUPLICATE = 'manual_duplicate',
}

/**
 * Sugestão de casamento. `first` é a saída (transferência, pagamento de fatura) ou a importada
 * (lançamento repetido); `second`, a entrada ou o lançamento manual.
 */
export interface MatchSuggestion {
  kind: MatchKind;
  first: Transaction;
  second: Transaction;
}
