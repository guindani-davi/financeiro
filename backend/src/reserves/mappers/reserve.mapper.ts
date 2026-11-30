import type { Reserve, ReserveLink, ReserveShareKind } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { Tables } from '../../database/types.js';

/** Campos editáveis de uma reserva, já validados. */
export interface ReserveData {
  readonly name: string;
  readonly description: string | null;
  readonly targetCents: number | null;
  readonly targetDate: string | null;
  readonly priority: number;
}

/** Vínculo novo, já validado. */
export interface ReserveLinkData {
  readonly id: string;
  readonly reserveId: string;
  readonly accountId: string;
  readonly shareKind: ReserveShareKind;
  readonly shareValue: number | null;
  readonly validFrom: string;
}

@Injectable()
export class ReserveMapper {
  public toReserve(row: Tables<'reserves'>): Reserve {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      targetCents: row.target_cents,
      targetDate: row.target_date,
      priority: row.priority,
      archived: row.archived_at !== null,
      updatedAt: row.updated_at,
    };
  }

  public toLink(row: Tables<'reserve_accounts'>): ReserveLink {
    return {
      id: row.id,
      reserveId: row.reserve_id,
      accountId: row.account_id,
      shareKind: row.share_kind as ReserveShareKind,
      shareValue: row.share_value,
      validFrom: row.valid_from,
      validTo: row.valid_to,
    };
  }

  public toColumns(data: ReserveData) {
    return {
      name: data.name,
      description: data.description,
      target_cents: data.targetCents,
      target_date: data.targetDate,
      priority: data.priority,
    };
  }
}
