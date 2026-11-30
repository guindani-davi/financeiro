import { Account, AccountType } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../common/models/audit-stamp.js';
import type { Tables, TablesInsert, TablesUpdate } from '../../database/types.js';

export interface NewAccountData {
  readonly id: string;
  readonly ownerId: string | null;
  readonly institutionId: string;
  readonly type: AccountType;
  readonly nickname: string;
  readonly openingBalanceCents: number;
  readonly openingBalanceDate: string;
  readonly closingDay: number | null;
  readonly dueDay: number | null;
}

export interface AccountChanges {
  readonly ownerId?: string | null;
  readonly institutionId?: string;
  readonly type?: AccountType;
  readonly nickname?: string;
  readonly openingBalanceCents?: number;
  readonly openingBalanceDate?: string;
  /** Os dois juntos (`null` tira os dias do cartão). */
  readonly closingDay?: number | null;
  readonly dueDay?: number | null;
  /** `Date` arquiva; `null` reativa; ausente não mexe. */
  readonly archivedAt?: Date | null;
}

@Injectable()
export class AccountMapper {
  public toModel(row: Tables<'accounts'>, balanceCents: number): Account {
    return new Account(
      row.id,
      row.owner_id,
      row.institution_id,
      row.type as AccountType,
      row.nickname,
      row.opening_balance_cents,
      row.opening_balance_date,
      balanceCents,
      row.archived_at,
      row.updated_at,
      row.closing_day,
      row.due_day,
    );
  }

  public toInsert(data: NewAccountData, audit: AuditStamp): TablesInsert<'accounts'> {
    return {
      id: data.id,
      owner_id: data.ownerId,
      institution_id: data.institutionId,
      type: data.type,
      nickname: data.nickname,
      opening_balance_cents: data.openingBalanceCents,
      opening_balance_date: data.openingBalanceDate,
      closing_day: data.closingDay,
      due_day: data.dueDay,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }

  public toUpdate(changes: AccountChanges, audit: AuditStamp): TablesUpdate<'accounts'> {
    return {
      ...(changes.ownerId !== undefined && { owner_id: changes.ownerId }),
      ...(changes.institutionId !== undefined && { institution_id: changes.institutionId }),
      ...(changes.type !== undefined && { type: changes.type }),
      ...(changes.nickname !== undefined && { nickname: changes.nickname }),
      ...(changes.openingBalanceCents !== undefined && {
        opening_balance_cents: changes.openingBalanceCents,
      }),
      ...(changes.openingBalanceDate !== undefined && {
        opening_balance_date: changes.openingBalanceDate,
      }),
      ...(changes.closingDay !== undefined && { closing_day: changes.closingDay }),
      ...(changes.dueDay !== undefined && { due_day: changes.dueDay }),
      ...(changes.archivedAt !== undefined && {
        archived_at: changes.archivedAt?.toISOString() ?? null,
      }),
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }
}
