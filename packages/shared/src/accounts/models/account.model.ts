import type { AccountType } from '../enums/account-type.enum.js';

/** Conta, cartão, investimento, benefício ou financiamento, com o saldo atual. */
export class Account {
  public constructor(
    public readonly id: string,
    /** Dono da conta; `null` = conta do casal. */
    public readonly ownerId: string | null,
    public readonly institutionId: string,
    public readonly type: AccountType,
    public readonly nickname: string,
    /** Saldo em `openingBalanceDate`, em centavos. */
    public readonly openingBalanceCents: number,
    /** `AAAA-MM-DD`. */
    public readonly openingBalanceDate: string,
    /** Saldo inicial + transações ativas, em centavos. */
    public readonly balanceCents: number,
    /** ISO 8601; `null` = ativa. */
    public readonly archivedAt: string | null,
    /** ISO 8601. Enviado de volta nas edições (optimistic locking). */
    public readonly updatedAt: string,
    /** Cartão: dia do fechamento da fatura (1 a 31); `null` nas outras contas. */
    public readonly closingDay: number | null = null,
    /** Cartão: dia do vencimento da fatura (1 a 31); `null` nas outras contas. */
    public readonly dueDay: number | null = null,
  ) {}

  public isActive(): boolean {
    return this.archivedAt === null;
  }

  public isShared(): boolean {
    return this.ownerId === null;
  }
}
