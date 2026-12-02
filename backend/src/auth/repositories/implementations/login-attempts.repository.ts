import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import type { LoginAttemptLimits } from '../../models/auth-tokens.model.js';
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

  public async reserve(
    email: string,
    ip: string,
    limits: LoginAttemptLimits,
  ): Promise<string | null> {
    const id = this.idGenerator.generate();
    const { data, error } = await this.database.client.rpc('reserve_login_attempt', {
      p_id: id,
      p_email: email,
      p_ip: ip,
      p_at: this.clock.nowIso(),
      p_since: limits.since.toISOString(),
      p_max_email_failures: limits.maxEmailFailures,
      p_max_ip_failures: limits.maxIpFailures,
    });
    if (error) throw toDomainException(error, LABELS);
    return data ? id : null;
  }

  public async complete(id: string, succeeded: boolean, userId: string | null): Promise<void> {
    const { error } = await this.database.client.rpc('complete_login_attempt', {
      p_id: id,
      p_succeeded: succeeded,
      ...(userId === null ? {} : { p_user_id: userId }),
    });
    if (error) throw toDomainException(error, LABELS);
  }
}
