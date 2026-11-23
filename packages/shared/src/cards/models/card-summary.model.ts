/** Situação de pagamento de uma fatura fechada. */
export enum CardBillStatus {
  PAID = 'paid',
  PARTIALLY_PAID = 'partially_paid',
  UNPAID = 'unpaid',
}

/** Fatura fechada do cartão, como o banco informa (valores positivos = devido). */
export interface CardBill {
  id: string;
  /** Competência = mês do vencimento (`AAAA-MM-01`). */
  referenceMonth: string;
  closingDate: string | null;
  dueDate: string;
  totalCents: number;
  minimumPaymentCents: number | null;
  paidCents: number;
  status: CardBillStatus;
}

/** Compra parcelada: as parcelas do mesmo cartão, data da compra, nº de parcelas e valor. */
export interface InstallmentPlan {
  description: string;
  purchaseDate: string | null;
  installmentCount: number;
  /** Última parcela que já chegou do banco. */
  lastInstallmentNumber: number;
  installmentCents: number;
  /** Parcelas que ainda vão cair e quanto somam. */
  remainingCount: number;
  remainingCents: number;
}

/** Faturas e parcelamentos de um cartão (UC-18). */
export interface CardSummary {
  accountId: string;
  /** Mais recentes primeiro. */
  bills: CardBill[];
  /** Só para o dono do cartão (as descrições podem ser da mesada); vazio para o outro. */
  installments: InstallmentPlan[];
  /** Saldo futuro comprometido: soma das parcelas que ainda vão cair. */
  committedFutureCents: number;
}
