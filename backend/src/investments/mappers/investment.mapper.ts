import {
  type InvestmentMovement,
  InvestmentMovementKind,
  type InvestmentSnapshot,
  TransactionType,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../common/models/audit-stamp.js';
import type { Database, Tables, TablesInsert } from '../../database/types.js';
import type { InvestmentMonthRow } from '../policies/investment-yield.js';

type MonthRow = Database['public']['Functions']['get_investment_months']['Returns'][number];

/** Movimento novo, já validado. Aporte e resgate levam as pontas da transferência. */
export interface InvestmentMovementData {
  readonly id: string;
  readonly accountId: string;
  readonly kind: InvestmentMovementKind;
  readonly movementDate: string;
  readonly grossCents: number;
  readonly incomeTaxCents: number;
  readonly iofCents: number;
  readonly description: string | null;
  readonly transfer: {
    readonly id: string;
    readonly outgoingId: string;
    readonly incomingId: string;
    readonly counterpartAccountId: string;
    /** Descrição das pontas (aparece em Lançamentos). */
    readonly description: string;
  } | null;
}

@Injectable()
export class InvestmentMapper {
  public toSnapshot(row: Tables<'investment_snapshots'>): InvestmentSnapshot {
    return {
      id: row.id,
      accountId: row.account_id,
      snapshotDate: row.snapshot_date,
      balanceCents: row.balance_cents,
      updatedAt: row.updated_at,
    };
  }

  public toMovement(
    row: Tables<'investment_movements'>,
    counterpartAccountId: string | null,
  ): InvestmentMovement {
    return {
      id: row.id,
      accountId: row.account_id,
      kind: row.kind as InvestmentMovementKind,
      movementDate: row.movement_date,
      grossCents: row.gross_cents,
      incomeTaxCents: row.income_tax_cents,
      iofCents: row.iof_cents,
      netCents: row.net_cents ?? row.gross_cents - row.income_tax_cents - row.iof_cents,
      counterpartAccountId,
      description: row.description,
      createdAt: row.created_at,
    };
  }

  public toMonthRow(row: MonthRow): InvestmentMonthRow {
    return {
      accountId: row.account_id,
      referenceMonth: row.reference_month,
      startCents: row.start_cents,
      endCents: row.end_cents,
      depositsCents: row.deposits_cents,
      withdrawalsCents: row.withdrawals_cents,
      adjustmentsCents: row.adjustments_cents,
      incomeTaxCents: row.income_tax_cents,
      iofCents: row.iof_cents,
      endSnapshotDate: row.end_snapshot_date ?? null,
    };
  }

  /** O movimento e, no aporte e no resgate, as duas pontas (o resgate transfere o líquido). */
  public toMovementRows(
    data: InvestmentMovementData,
    audit: AuditStamp,
  ): {
    movement: Record<string, unknown>;
    outgoing: TablesInsert<'transactions'> | null;
    incoming: TablesInsert<'transactions'> | null;
  } {
    const stamp = {
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    };
    const movement = {
      id: data.id,
      account_id: data.accountId,
      kind: data.kind,
      movement_date: data.movementDate,
      gross_cents: data.grossCents,
      income_tax_cents: data.incomeTaxCents,
      iof_cents: data.iofCents,
      transfer_id: data.transfer?.id ?? null,
      description: data.description,
      ...stamp,
    };
    if (!data.transfer) {
      return { movement, outgoing: null, incoming: null };
    }
    const deposit = data.kind === InvestmentMovementKind.DEPOSIT;
    const amount = deposit
      ? data.grossCents
      : data.grossCents - data.incomeTaxCents - data.iofCents;
    const common = {
      type: deposit ? TransactionType.INVESTMENT_DEPOSIT : TransactionType.INVESTMENT_WITHDRAWAL,
      transfer_id: data.transfer.id,
      transaction_date: data.movementDate,
      reference_month: `${data.movementDate.slice(0, 7)}-01`,
      description: data.transfer.description,
      original_description: data.transfer.description,
      ...stamp,
    };
    return {
      movement,
      outgoing: {
        ...common,
        id: data.transfer.outgoingId,
        account_id: deposit ? data.transfer.counterpartAccountId : data.accountId,
        amount_cents: -amount,
      },
      incoming: {
        ...common,
        id: data.transfer.incomingId,
        account_id: deposit ? data.accountId : data.transfer.counterpartAccountId,
        amount_cents: amount,
      },
    };
  }
}
