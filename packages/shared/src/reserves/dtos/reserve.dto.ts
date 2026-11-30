import type { Reserve, ReserveLink } from '../models/reserve.model.js';

export interface CreateReserveBody {
  name: Reserve['name'];
  description: Reserve['description'];
  targetCents: Reserve['targetCents'];
  targetDate: Reserve['targetDate'];
  priority: Reserve['priority'];
}

export interface UpdateReserveBody extends CreateReserveBody {
  archived: Reserve['archived'];
  updatedAt: Reserve['updatedAt'];
}

/** Vincular uma conta de investimento a partir de uma data (UC-54). */
export interface AddReserveLinkBody {
  accountId: ReserveLink['accountId'];
  shareKind: ReserveLink['shareKind'];
  shareValue: ReserveLink['shareValue'];
  validFrom: ReserveLink['validFrom'];
}

/** Encerrar um vínculo: deixa de valer em `validTo` (o histórico antes continua). */
export interface EndReserveLinkBody {
  validTo: NonNullable<ReserveLink['validTo']>;
}
