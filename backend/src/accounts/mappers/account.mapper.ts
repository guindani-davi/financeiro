import { Account, AccountSource, AccountType } from '@financeiro/shared';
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
  /** Vínculo com uma conta do Pluggy (conta criada a partir do Open Finance). */
  readonly providerLink?: ProviderLink;
}

/** Conta do Pluggy ligada a uma conta do app. */
export interface ProviderLink {
  readonly connectionId: string;
  readonly externalId: string;
}

export interface AccountChanges {
  readonly ownerId?: string | null;
  readonly institutionId?: string;
  readonly type?: AccountType;
  readonly nickname?: string;
  readonly openingBalanceCents?: number;
  readonly openingBalanceDate?: string;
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
      row.source as AccountSource,
      row.connection_id,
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
      ...(data.providerLink && {
        source: AccountSource.OPEN_FINANCE,
        connection_id: data.providerLink.connectionId,
        external_id: data.providerLink.externalId,
      }),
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
      ...(changes.archivedAt !== undefined && {
        archived_at: changes.archivedAt?.toISOString() ?? null,
      }),
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }
}
