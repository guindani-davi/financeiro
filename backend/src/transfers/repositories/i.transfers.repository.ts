import type { Transfer } from '@financeiro/shared';
import type { TransferData } from '../mappers/transfer.mapper.js';

export abstract class ITransfersRepository {
  /** Só transferências ativas (as duas pontas não arquivadas); `null` se não existe. */
  public abstract findById(id: Transfer['id']): Promise<Transfer | null>;

  public abstract create(data: TransferData, actorId: string): Promise<void>;

  /** `false` = alguém alterou (ou excluiu) desde `expectedUpdatedAt`. */
  public abstract update(
    data: TransferData,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<boolean>;

  /** Arquiva as duas pontas. `false` = alguém alterou desde `expectedUpdatedAt`. */
  public abstract archive(
    id: Transfer['id'],
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<boolean>;
}
