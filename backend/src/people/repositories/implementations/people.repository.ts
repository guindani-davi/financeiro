import type { Person } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Tables } from '../../../database/types.js';
import { IPeopleRepository, type PersonData } from '../i.people.repository.js';

const LABELS: EntityLabels = { definite: 'a pessoa', indefinite: 'uma pessoa ativa com esse nome' };

@Injectable()
export class PeopleRepository extends IPeopleRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async list(): Promise<Person[]> {
    const { data, error } = await this.database.client.from('people').select('*').order('name');
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => this.toPerson(row));
  }

  public async findByIds(ids: readonly string[]): Promise<Person[]> {
    if (ids.length === 0) return [];
    const { data, error } = await this.database.client
      .from('people')
      .select('*')
      .in('id', [...ids]);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => this.toPerson(row));
  }

  public async create(id: string, data: PersonData, audit: AuditStamp): Promise<void> {
    const { error } = await this.database.client.from('people').insert({
      id,
      ...this.toColumns(data),
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    });
    if (error) throw toDomainException(error, LABELS);
  }

  public async update(
    id: string,
    data: PersonData & { readonly archived: boolean },
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean> {
    const { data: current, error: readError } = await this.database.client
      .from('people')
      .select('archived_at')
      .eq('id', id)
      .maybeSingle();
    if (readError) throw toDomainException(readError, LABELS);
    const { data: updated, error } = await this.database.client
      .from('people')
      .update({
        ...this.toColumns(data),
        // Arquivar guarda a data; continuar arquivada não a muda.
        archived_at: data.archived ? (current?.archived_at ?? audit.at) : null,
        updated_at: audit.at,
        updated_by: audit.by,
      })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('id')
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return updated !== null;
  }

  private toColumns(data: PersonData) {
    return {
      name: data.name,
      document: data.document,
      pix_key: data.pixKey,
      notes: data.notes,
    };
  }

  private toPerson(row: Tables<'people'>): Person {
    return {
      id: row.id,
      name: row.name,
      document: row.document,
      pixKey: row.pix_key,
      notes: row.notes,
      archived: row.archived_at !== null,
      updatedAt: row.updated_at,
    };
  }
}
