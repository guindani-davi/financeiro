/** Transferência entre contas: as duas pontas (saída e entrada) vistas como uma coisa só. */
export class Transfer {
  public constructor(
    /** O `transferId` que liga as duas transações. */
    public readonly id: string,
    public readonly fromAccountId: string,
    public readonly toAccountId: string,
    /** Sempre positivo, em centavos. */
    public readonly amountCents: number,
    /** `AAAA-MM-DD`. */
    public readonly transactionDate: string,
    /** Competência: `AAAA-MM-01`. */
    public readonly referenceMonth: string,
    public readonly description: string,
    /** Id da transação de saída e da de entrada. */
    public readonly outgoingTransactionId: string,
    public readonly incomingTransactionId: string,
    /** ISO 8601 (o mesmo nas duas pontas). Enviado de volta nas edições. */
    public readonly updatedAt: string,
  ) {}
}
