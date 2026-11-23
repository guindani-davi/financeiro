import { BankStatus, ReviewStatus, TransactionSource } from '../enums/transaction-status.enum.js';
import { TransactionType } from '../enums/transaction-type.enum.js';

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
  ) {}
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
    public readonly originalDescription: string,
    /** Liga as duas pontas de uma transferência. */
    public readonly transferId: string | null,
    public readonly items: readonly TransactionItem[],
    /** ISO 8601. Enviado de volta nas edições (optimistic locking). */
    public readonly updatedAt: string,
    public readonly source: TransactionSource = TransactionSource.MANUAL,
    public readonly bankStatus: BankStatus = BankStatus.POSTED,
    /** `pending` = importada e ainda não revisada (só o dono vê). */
    public readonly reviewStatus: ReviewStatus = ReviewStatus.REVIEWED,
  ) {}

  public hasItems(): boolean {
    return this.type === TransactionType.EXPENSE || this.type === TransactionType.INCOME;
  }
}
