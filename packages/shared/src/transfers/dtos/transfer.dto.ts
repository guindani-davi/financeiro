import type { Transfer } from '../models/transfer.model.js';

export interface CreateTransferBody {
  fromAccountId: Transfer['fromAccountId'];
  toAccountId: Transfer['toAccountId'];
  /** Maior que zero. */
  amountCents: Transfer['amountCents'];
  transactionDate: Transfer['transactionDate'];
  referenceMonth: Transfer['referenceMonth'];
  description: Transfer['description'];
}

export interface UpdateTransferBody extends CreateTransferBody {
  updatedAt: Transfer['updatedAt'];
}
