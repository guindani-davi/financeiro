/** Situação de uma fatura (UC-18), calculada pelos lançamentos do cartão. */
export enum CardBillStatus {
  /** Ainda não fechou: as compras continuam entrando. */
  OPEN = 'open',
  PAID = 'paid',
  PARTIALLY_PAID = 'partially_paid',
  UNPAID = 'unpaid',
}

/** Fatura de um mês, calculada pelo app (valores positivos = devido). */
export interface CardBill {
  /** Competência = mês do vencimento (`AAAA-MM-01`). */
  referenceMonth: string;
  closingDate: string;
  dueDate: string;
  /** Compras menos estornos da competência. */
  totalCents: number;
  /** Pagamentos aplicados a esta fatura (os pagamentos quitam as mais antigas primeiro). */
  paidCents: number;
  status: CardBillStatus;
}

/** Compra parcelada: as parcelas criadas juntas no lançamento. */
export interface InstallmentPlan {
  description: string;
  purchaseDate: string;
  installmentCount: number;
  /** Valor total da compra. */
  totalCents: number;
  /** Parcelas em faturas que ainda não fecharam e quanto somam. */
  remainingCount: number;
  remainingCents: number;
}

/** Faturas e parcelamentos de um cartão (UC-18). */
export interface CardSummary {
  accountId: string;
  /** `null` = cartão sem dias de fechamento e vencimento (sem faturas calculadas). */
  closingDay: number | null;
  dueDay: number | null;
  /** Mais recentes primeiro (inclui as futuras com parcelas). */
  bills: CardBill[];
  /** Soma do que falta pagar nas faturas já fechadas. */
  closedOpenCents: number;
  /** Só para o dono do cartão (as descrições podem ser da mesada); vazio para o outro. */
  installments: InstallmentPlan[];
  /** Saldo futuro comprometido: soma das parcelas que ainda vão cair. */
  committedFutureCents: number;
}
