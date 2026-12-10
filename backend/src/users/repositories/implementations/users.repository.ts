import type { Appearance, CardCompetence } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { type NewUserData, UserMapper } from '../../mappers/user.mapper.js';
import type { User } from '../../models/user.model.js';
import { IUsersRepository } from '../i.users.repository.js';

const LABELS: EntityLabels = { definite: 'o usuário', indefinite: 'um usuário' };

@Injectable()
export class UsersRepository extends IUsersRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;
  private readonly mapper: UserMapper;

  public constructor(database: IDatabaseClient, clock: IClock, mapper: UserMapper) {
    super();
    this.database = database;
    this.clock = clock;
    this.mapper = mapper;
  }

  public async getById(id: User['id']): Promise<User | null> {
    const { data, error } = await this.database.client
      .from('users')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data ? this.mapper.toModel(data) : null;
  }

  public async listActive(): Promise<User[]> {
    const { data, error } = await this.database.client
      .from('users')
      .select('*')
      .is('archived_at', null)
      .order('name');
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => this.mapper.toModel(row));
  }

  public async getActiveByEmail(email: User['email']): Promise<User | null> {
    const { data, error } = await this.database.client
      .from('users')
      .select('*')
      .eq('email', email.toLowerCase())
      .is('archived_at', null)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data ? this.mapper.toModel(data) : null;
  }

  public async create(data: NewUserData, actorId: string | null): Promise<User> {
    const row = this.mapper.toInsert(data, { at: this.clock.nowIso(), by: actorId });
    const { data: created, error } = await this.database.client
      .from('users')
      .insert(row)
      .select('*')
      .single();
    if (error) throw toDomainException(error, LABELS);
    return this.mapper.toModel(created);
  }

  public async updateAppearance(id: User['id'], appearance: Appearance): Promise<User> {
    const row = this.mapper.toAppearanceUpdate(appearance, { at: this.clock.nowIso(), by: id });
    const { data, error } = await this.database.client
      .from('users')
      .update(row)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw toDomainException(error, LABELS);
    return this.mapper.toModel(data);
  }

  public async updateCardCompetence(id: User['id'], mode: CardCompetence): Promise<User> {
    const { error } = await this.database.client.rpc('set_card_competence', {
      p_user_id: id,
      p_mode: mode,
      p_at: this.clock.nowIso(),
    });
    if (error) throw toDomainException(error, LABELS);
    const user = await this.getById(id);
    if (!user) throw new EntityNotFoundException('o usuário');
    return user;
  }
}
