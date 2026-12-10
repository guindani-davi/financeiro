import { TransactionType } from '../enums/transaction-type.enum.js';

/** Parte de uma pessoa num item de despesa (UC-41). */
export interface SplitShare {
  personId: string;
  /** Valor que a pessoa deve devolver, em centavos (positivo). */
  expectedAmountCents: number;
}

/** Parte de uma despesa ou receita, numa subcategoria. */
export class TransactionItem {
  public constructor(
    public readonly id: string,
    public readonly subcategoryId: string,
    /** Sempre positivo, em centavos. */
    public readonly amountCents: number,
    public readonly notes: string | null,
    /** Item de mesada. Só aparece para o dono da conta. */
    public readonly isPrivate: boolean,
    /** Partes de outras pessoas; o resto é do casal (G22). */
    public readonly shares: readonly SplitShare[] = [],
  ) {}

  /** O que fica com o casal: o item menos as partes das pessoas. */
  public coupleAmountCents(): number {
    return (
      this.amountCents - this.shares.reduce((sum, share) => sum + share.expectedAmountCents, 0)
    );
  }
}

/**
 * Transação como o usuário que pediu pode vê-la. Para quem não é o dono da conta, os itens
 * privados já vêm removidos e o valor é a soma dos itens visíveis (UC-17).
 */
export class Transaction {
  public constructor(
    public readonly id: string,
    public readonly accountId: string,
    public readonly type: TransactionType,
    /** `AAAA-MM-DD`. */
    public readonly transactionDate: string,
    /** Competência: `AAAA-MM-01`. */
    public readonly referenceMonth: string,
    /** Com sinal: positivo entra na conta, negativo sai. */
    public readonly amountCents: number,
    public readonly description: string,
    /** Liga as duas pontas de uma transferência. */
    public readonly transferId: string | null,
    public readonly items: readonly TransactionItem[],
    /** ISO 8601. Enviado de volta nas edições (optimistic locking). */
    public readonly updatedAt: string,
    /** Compra parcelada no cartão: parcela atual e total (`null` = à vista). */
    public readonly installmentNumber: number | null = null,
    public readonly installmentCount: number | null = null,
    /**
     * Cartão: a fatura (mês do vencimento, `AAAA-MM-01`). A competência sai dela e da escolha do
     * dono do cartão (mês do vencimento ou o anterior). `null` fora do cartão.
     */
    public readonly billMonth: string | null = null,
  ) {}

  public hasItems(): boolean {
    return this.type === TransactionType.EXPENSE || this.type === TransactionType.INCOME;
  }
}
