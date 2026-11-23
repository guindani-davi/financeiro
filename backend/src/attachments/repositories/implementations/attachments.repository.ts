import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import {
  AttachmentMapper,
  type AttachmentRecord,
  type NewAttachmentData,
} from '../../mappers/attachment.mapper.js';
import { IAttachmentsRepository } from '../i.attachments.repository.js';

const LABELS: EntityLabels = { definite: 'o comprovante', indefinite: 'um comprovante' };

@Injectable()
export class AttachmentsRepository extends IAttachmentsRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;
  private readonly mapper: AttachmentMapper;

  public constructor(database: IDatabaseClient, clock: IClock, mapper: AttachmentMapper) {
    super();
    this.database = database;
    this.clock = clock;
    this.mapper = mapper;
  }

  public async listByTransaction(transactionId: string): Promise<AttachmentRecord[]> {
    const { data, error } = await this.database.client
      .from('attachments')
      .select('*')
      .eq('transaction_id', transactionId)
      .is('archived_at', null)
      .order('created_at')
      .order('id');
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => this.mapper.toRecord(row));
  }

  public async findById(id: string): Promise<AttachmentRecord | null> {
    const { data, error } = await this.database.client
      .from('attachments')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data ? this.mapper.toRecord(data) : null;
  }

  public async create(data: NewAttachmentData, actorId: string): Promise<AttachmentRecord> {
    const row = this.mapper.toInsert(data, { at: this.clock.nowIso(), by: actorId });
    const { data: created, error } = await this.database.client
      .from('attachments')
      .insert(row)
      .select('*')
      .single();
    if (error) throw toDomainException(error, LABELS);
    return this.mapper.toRecord(created);
  }

  public async archive(id: string, expectedUpdatedAt: string, actorId: string): Promise<boolean> {
    const at = this.clock.nowIso();
    const { data, error } = await this.database.client
      .from('attachments')
      .update({ archived_at: at, updated_at: at, updated_by: actorId })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .is('archived_at', null)
      .select('id');
    if (error) throw toDomainException(error, LABELS);
    return data.length > 0;
  }
}
