import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import type { LoginAttempt } from '../../models/auth-tokens.model.js';
import { ILoginAttemptsRepository } from '../i.login-attempts.repository.js';

const LABELS: EntityLabels = { definite: 'a tentativa de login', indefinite: 'uma tentativa' };

@Injectable()
export class LoginAttemptsRepository extends ILoginAttemptsRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;
  private readonly idGenerator: IIdGenerator;

  public constructor(database: IDatabaseClient, clock: IClock, idGenerator: IIdGenerator) {
    super();
    this.database = database;
    this.clock = clock;
    this.idGenerator = idGenerator;
  }

  public async record(attempt: LoginAttempt): Promise<void> {
    const { error } = await this.database.client.from('login_attempts').insert({
      id: this.idGenerator.generate(),
      email: attempt.email,
      ip: attempt.ip,
      succeeded: attempt.succeeded,
      user_id: attempt.userId,
      attempted_at: this.clock.nowIso(),
    });
    if (error) throw toDomainException(error, LABELS);
  }

  public async countEmailFailuresSince(email: string, since: Date): Promise<number> {
    const { data: lastSuccess, error: successError } = await this.database.client
      .from('login_attempts')
      .select('attempted_at')
      .eq('email', email)
      .eq('succeeded', true)
      .order('attempted_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (successError) throw toDomainException(successError, LABELS);

    const from =
      lastSuccess && new Date(lastSuccess.attempted_at) > since
        ? lastSuccess.attempted_at
        : since.toISOString();

    const { count, error } = await this.database.client
      .from('login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('email', email)
      .eq('succeeded', false)
      .gt('attempted_at', from);
    if (error) throw toDomainException(error, LABELS);
    return count ?? 0;
  }

  public async countIpFailuresSince(ip: string, since: Date): Promise<number> {
    const { count, error } = await this.database.client
      .from('login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('ip', ip)
      .eq('succeeded', false)
      .gt('attempted_at', since.toISOString());
    if (error) throw toDomainException(error, LABELS);
    return count ?? 0;
  }
}
