import type { Account } from '../models/account.model.js';

export const ACCOUNT_NICKNAME_MAX_LENGTH = 60;

export interface CreateAccountBody {
  ownerId: Account['ownerId'];
  institutionId: Account['institutionId'];
  type: Account['type'];
  nickname: Account['nickname'];
  openingBalanceCents: Account['openingBalanceCents'];
  openingBalanceDate: Account['openingBalanceDate'];
  /** Só no cartão, e os dois juntos (UC-18). */
  closingDay?: Account['closingDay'];
  dueDay?: Account['dueDay'];
}

export interface UpdateAccountBody {
  ownerId?: Account['ownerId'];
  institutionId?: Account['institutionId'];
  type?: Account['type'];
  nickname?: Account['nickname'];
  openingBalanceCents?: Account['openingBalanceCents'];
  openingBalanceDate?: Account['openingBalanceDate'];
  closingDay?: Account['closingDay'];
  dueDay?: Account['dueDay'];
  /** `true` arquiva; `false` reativa. */
  archived?: boolean;
  /** O `updatedAt` lido; se outra pessoa alterou depois, a API responde 409. */
  updatedAt: Account['updatedAt'];
}
