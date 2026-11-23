import type { Transfer } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Json } from '../../../database/types.js';
import { TransferLegsInvalidException } from '../../exceptions/transfer-legs-invalid/transfer-legs-invalid.exception.js';
import { type TransferData, TransferMapper } from '../../mappers/transfer.mapper.js';
import { ITransfersRepository } from '../i.transfers.repository.js';

const LABELS: EntityLabels = { definite: 'a transferência', indefinite: 'uma transferência' };

const FUNCTION_ERRORS = {
  TRANSFER_LEGS_INVALID: () => new TransferLegsInvalidException(),
  CONCURRENT_MODIFICATION: () => new ConcurrentModificationException(),
};

@Injectable()
export class TransfersRepository extends ITransfersRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;
  private readonly mapper: TransferMapper;

  public constructor(database: IDatabaseClient, clock: IClock, mapper: TransferMapper) {
    super();
    this.database = database;
    this.clock = clock;
    this.mapper = mapper;
  }

  public async findById(id: Transfer['id']): Promise<Transfer | null> {
    const { data, error } = await this.database.client
      .from('transactions')
      .select('*')
      .eq('transfer_id', id)
      .is('archived_at', null);
    if (error) throw toDomainException(error, LABELS);
    return this.mapper.toModel(data);
  }

  public async create(data: TransferData, actorId: string): Promise<void> {
    const [outgoing, incoming] = this.mapper.toLegs(data, this.stamp(actorId));
    const { error } = await this.database.client.rpc('create_transfer', {
      p_outgoing: outgoing as Json,
      p_incoming: incoming as Json,
    });
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
  }

  public async update(
    data: TransferData,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<boolean> {
    const [outgoing, incoming] = this.mapper.toLegs(data, this.stamp(actorId));
    const { data: updated, error } = await this.database.client.rpc('update_transfer', {
      p_outgoing: outgoing as Json,
      p_incoming: incoming as Json,
      p_expected_updated_at: expectedUpdatedAt,
    });
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
    return updated;
  }

  public async archive(
    id: Transfer['id'],
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<boolean> {
    const audit = this.stamp(actorId);
    // Um comando só arquiva as duas pontas (têm o mesmo updated_at); a regra das pontas
    // aceita zero ativas.
    const { data, error } = await this.database.client
      .from('transactions')
      .update({ archived_at: audit.at, updated_at: audit.at, updated_by: audit.by })
      .eq('transfer_id', id)
      .eq('updated_at', expectedUpdatedAt)
      .is('archived_at', null)
      .select('id');
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
    return data.length === 2;
  }

  private stamp(actorId: string): AuditStamp {
    return { at: this.clock.nowIso(), by: actorId };
  }
}
