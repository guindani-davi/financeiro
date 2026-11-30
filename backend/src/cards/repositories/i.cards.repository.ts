/** Soma de uma competência do cartão (`get_card_months`). */
export interface CardMonthRow {
  readonly referenceMonth: string;
  /** Compras menos estornos (positivo = devido). */
  readonly chargesCents: number;
  /** Pagamentos que entraram no cartão. */
  readonly paymentsCents: number;
}

/** Parcela de uma compra, como está nas transações do cartão. */
export interface InstallmentRow {
  readonly description: string;
  readonly purchaseDate: string;
  readonly referenceMonth: string;
  readonly installmentNumber: number;
  readonly installmentCount: number;
  /** Sinal do app (compra negativa). */
  readonly amountCents: number;
}

export abstract class ICardsRepository {
  public abstract months(accountId: string): Promise<CardMonthRow[]>;

  /** Parcelas ativas (não arquivadas) da conta. */
  public abstract listInstallments(accountId: string): Promise<InstallmentRow[]>;
}
