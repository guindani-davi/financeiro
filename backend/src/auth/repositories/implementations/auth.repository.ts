import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { InvalidPasswordResetTokenException } from '../../exceptions/invalid-password-reset-token/invalid-password-reset-token.exception.js';
import { PasswordResetToken, RefreshToken } from '../../models/auth-tokens.model.js';
import {
  IAuthRepository,
  type IssueRefreshTokenOptions,
  type IssueRefreshTokenOutcome,
  type NewToken,
  type PasswordResetLimits,
} from '../i.auth.repository.js';

const SESSION: EntityLabels = { definite: 'a sessão', indefinite: 'uma sessão' };
const RESET: EntityLabels = { definite: 'o pedido de redefinição', indefinite: 'um pedido' };

@Injectable()
export class AuthRepository extends IAuthRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;

  public constructor(database: IDatabaseClient, clock: IClock) {
    super();
    this.database = database;
    this.clock = clock;
  }

  public async issueRefreshToken(
    token: NewToken,
    options: IssueRefreshTokenOptions,
  ): Promise<IssueRefreshTokenOutcome> {
    const { data, error } = await this.database.client.rpc('issue_refresh_token', {
      p_id: token.id,
      p_user_id: token.userId,
      p_hashed_token: token.hashedToken,
      p_expires_at: token.expiresAt.toISOString(),
      p_now: this.clock.nowIso(),
      ...(options.rotateFrom === undefined ? {} : { p_rotate_from: options.rotateFrom }),
      ...(options.expectedHashedPassword === undefined
        ? {}
        : { p_expected_hashed_password: options.expectedHashedPassword }),
      ...(options.reuseGraceSeconds === undefined
        ? {}
        : { p_reuse_grace_seconds: options.reuseGraceSeconds }),
    });
    if (error) throw toDomainException(error, SESSION);
    return data as IssueRefreshTokenOutcome;
  }

  public async getRefreshTokenByHash(hashedToken: string): Promise<RefreshToken | null> {
    const { data, error } = await this.database.client
      .from('refresh_tokens')
      .select('id, user_id, expires_at, revoked_at')
      .eq('hashed_token', hashedToken)
      .maybeSingle();
    if (error) throw toDomainException(error, SESSION);
    return data
      ? new RefreshToken(
          data.id,
          data.user_id,
          new Date(data.expires_at),
          data.revoked_at === null ? null : new Date(data.revoked_at),
        )
      : null;
  }

  public async revokeRefreshTokenIfActive(token: RefreshToken): Promise<boolean> {
    const now = this.clock.nowIso();
    const { data, error } = await this.database.client
      .from('refresh_tokens')
      .update({ revoked_at: now, updated_at: now, updated_by: token.userId })
      .eq('id', token.id)
      .is('revoked_at', null)
      .select('id');
    if (error) throw toDomainException(error, SESSION);
    return data.length === 1;
  }

  public async revokeRefreshTokenByHash(hashedToken: string): Promise<void> {
    const token = await this.getRefreshTokenByHash(hashedToken);
    if (token && !token.isRevoked()) {
      await this.revokeRefreshTokenIfActive(token);
    }
  }

  public async revokeAllRefreshTokens(userId: string): Promise<void> {
    const now = this.clock.nowIso();
    const { error } = await this.database.client
      .from('refresh_tokens')
      .update({ revoked_at: now, updated_at: now, updated_by: userId })
      .eq('user_id', userId)
      .is('revoked_at', null);
    if (error) throw toDomainException(error, SESSION);
  }

  public async replacePasswordResetToken(
    token: NewToken,
    limits: PasswordResetLimits,
  ): Promise<boolean> {
    const { data, error } = await this.database.client.rpc('start_password_reset', {
      p_id: token.id,
      p_user_id: token.userId,
      p_hashed_token: token.hashedToken,
      p_expires_at: token.expiresAt.toISOString(),
      p_now: this.clock.nowIso(),
      p_max_per_hour: limits.maxPerHour,
      p_max_per_day: limits.maxPerDay,
    });
    if (error) throw toDomainException(error, RESET);
    return data === true;
  }

  public async getActivePasswordResetTokenByHash(
    hashedToken: string,
  ): Promise<PasswordResetToken | null> {
    const { data, error } = await this.database.client
      .from('password_reset_tokens')
      .select('id, user_id')
      .eq('hashed_token', hashedToken)
      .is('used_at', null)
      .gt('expires_at', this.clock.nowIso())
      .maybeSingle();
    if (error) throw toDomainException(error, RESET);
    return data ? new PasswordResetToken(data.id, data.user_id) : null;
  }

  public async completePasswordReset(
    token: PasswordResetToken,
    hashedPassword: string,
  ): Promise<void> {
    const { error } = await this.database.client.rpc('complete_password_reset', {
      p_user_id: token.userId,
      p_token_id: token.id,
      p_hashed_password: hashedPassword,
      p_now: this.clock.nowIso(),
    });
    if (error) {
      throw toDomainException(error, RESET, {
        INVALID_PASSWORD_RESET_TOKEN: () => new InvalidPasswordResetTokenException(),
      });
    }
  }

  private toInsert(token: NewToken) {
    const now = this.clock.nowIso();
    return {
      id: token.id,
      user_id: token.userId,
      hashed_token: token.hashedToken,
      expires_at: token.expiresAt.toISOString(),
      created_at: now,
      created_by: token.userId,
      updated_at: now,
      updated_by: token.userId,
    };
  }
}
