import type { CardBill } from '@financeiro/shared';

/** Parcela de uma compra, como está nas transações do cartão. */
export interface InstallmentRow {
  readonly description: string;
  readonly purchaseDate: string | null;
  readonly transactionDate: string;
  readonly installmentNumber: number;
  readonly installmentCount: number;
  /** Sinal do app (compra negativa). */
  readonly amountCents: number;
}

export abstract class ICardsRepository {
  /** Faturas da conta, mais recentes primeiro (sem a situação, que o serviço calcula). */
  public abstract listBills(accountId: string, limit: number): Promise<Omit<CardBill, 'status'>[]>;

  /** Parcelas ativas (não arquivadas nem canceladas) da conta. */
  public abstract listInstallments(accountId: string): Promise<InstallmentRow[]>;
}
