import { TransactionType } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { TransactionWriteForbiddenException } from '../exceptions/transaction-write-forbidden/transaction-write-forbidden.exception.js';

/**
 * Quem pode lançar, editar ou excluir (G1): numa conta com dono, só o dono; numa conta do
 * casal, os dois; transferências, qualquer um dos dois.
 */
@Injectable()
export class TransactionWritePolicy {
  public canWrite(accountOwnerId: string | null, type: TransactionType, viewerId: string): boolean {
    return (
      type === TransactionType.TRANSFER || accountOwnerId === null || accountOwnerId === viewerId
    );
  }

  public assertCanWrite(
    accountOwnerId: string | null,
    type: TransactionType,
    viewerId: string,
  ): void {
    if (!this.canWrite(accountOwnerId, type, viewerId)) {
      throw new TransactionWriteForbiddenException();
    }
  }
}
