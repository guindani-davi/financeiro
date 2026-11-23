import type { Institution } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import {
  type InstitutionChanges,
  InstitutionMapper,
  type NewInstitutionData,
} from '../../mappers/institution.mapper.js';
import { IInstitutionsRepository } from '../i.institutions.repository.js';

const LABELS: EntityLabels = { definite: 'a instituição', indefinite: 'uma instituição' };

@Injectable()
export class InstitutionsRepository extends IInstitutionsRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;
  private readonly mapper: InstitutionMapper;

  public constructor(database: IDatabaseClient, clock: IClock, mapper: InstitutionMapper) {
    super();
    this.database = database;
    this.clock = clock;
    this.mapper = mapper;
  }

  public async list(): Promise<Institution[]> {
    const { data, error } = await this.database.client
      .from('institutions')
      .select('*')
      .order('name');
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => this.mapper.toModel(row));
  }

  public async findById(id: Institution['id']): Promise<Institution | null> {
    const { data, error } = await this.database.client
      .from('institutions')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data ? this.mapper.toModel(data) : null;
  }

  public async create(data: NewInstitutionData, actorId: string): Promise<Institution> {
    const row = this.mapper.toInsert(data, { at: this.clock.nowIso(), by: actorId });
    const { data: created, error } = await this.database.client
      .from('institutions')
      .insert(row)
      .select('*')
      .single();
    if (error) throw toDomainException(error, LABELS);
    return this.mapper.toModel(created);
  }

  public async update(
    id: Institution['id'],
    changes: InstitutionChanges,
    expectedUpdatedAt: Institution['updatedAt'],
    actorId: string,
  ): Promise<Institution | null> {
    const row = this.mapper.toUpdate(changes, { at: this.clock.nowIso(), by: actorId });
    const { data, error } = await this.database.client
      .from('institutions')
      .update(row)
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('*')
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data ? this.mapper.toModel(data) : null;
  }
}
