import { Transfer, TransactionType } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../common/models/audit-stamp.js';
import type { Tables, TablesInsert } from '../../database/types.js';

export interface TransferData {
  /** O `transfer_id`. */
  readonly id: string;
  readonly outgoingId: string;
  readonly incomingId: string;
  readonly fromAccountId: string;
  readonly toAccountId: string;
  /** Positivo; a saída grava negativo. */
  readonly amountCents: number;
  readonly transactionDate: string;
  readonly referenceMonth: string;
  readonly description: string;
}

@Injectable()
export class TransferMapper {
  /** Junta as duas pontas; `null` se não forem exatamente uma saída e uma entrada. */
  public toModel(legs: readonly Tables<'transactions'>[]): Transfer | null {
    const outgoing = legs.find((leg) => leg.amount_cents < 0);
    const incoming = legs.find((leg) => leg.amount_cents > 0);
    if (legs.length !== 2 || !outgoing || !incoming || !outgoing.transfer_id) {
      return null;
    }
    return new Transfer(
      outgoing.transfer_id,
      outgoing.account_id,
      incoming.account_id,
      incoming.amount_cents,
      outgoing.transaction_date,
      outgoing.reference_month,
      outgoing.description,
      outgoing.id,
      incoming.id,
      outgoing.updated_at,
    );
  }

  /** As duas linhas, com o mesmo `updated_at` (a edição usa isso como versão). */
  public toLegs(
    data: TransferData,
    audit: AuditStamp,
  ): [TablesInsert<'transactions'>, TablesInsert<'transactions'>] {
    const common = {
      type: TransactionType.TRANSFER,
      transfer_id: data.id,
      transaction_date: data.transactionDate,
      reference_month: data.referenceMonth,
      description: data.description,
      original_description: data.description,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    };
    return [
      {
        ...common,
        id: data.outgoingId,
        account_id: data.fromAccountId,
        amount_cents: -data.amountCents,
      },
      {
        ...common,
        id: data.incomingId,
        account_id: data.toAccountId,
        amount_cents: data.amountCents,
      },
    ];
  }
}
