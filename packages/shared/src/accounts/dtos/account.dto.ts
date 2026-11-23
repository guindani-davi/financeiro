import type { Account } from '../models/account.model.js';

export const ACCOUNT_NICKNAME_MAX_LENGTH = 60;

export interface CreateAccountBody {
  ownerId: Account['ownerId'];
  institutionId: Account['institutionId'];
  type: Account['type'];
  nickname: Account['nickname'];
  openingBalanceCents: Account['openingBalanceCents'];
  openingBalanceDate: Account['openingBalanceDate'];
}

export interface UpdateAccountBody {
  ownerId?: Account['ownerId'];
  institutionId?: Account['institutionId'];
  type?: Account['type'];
  nickname?: Account['nickname'];
  openingBalanceCents?: Account['openingBalanceCents'];
  openingBalanceDate?: Account['openingBalanceDate'];
  /** `true` arquiva; `false` reativa. */
  archived?: boolean;
  /** O `updatedAt` lido; se outra pessoa alterou depois, a API responde 409. */
  updatedAt: Account['updatedAt'];
}
