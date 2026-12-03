import type {
  CompletePasswordResetBody,
  LoginBody,
  StartPasswordResetBody,
} from '@financeiro/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { IClock } from '../../../clock/i.clock.js';
import type { EnvironmentVariables } from '../../../common/config/environment-variables.js';
import { IPasswordHasher } from '../../../crypto/i.password-hasher.js';
import { ITokenHasher } from '../../../crypto/i.token-hasher.js';
import { IEmailService } from '../../../email/i.email.service.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import type { User } from '../../../users/models/user.model.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import { InvalidCredentialsException } from '../../exceptions/invalid-credentials/invalid-credentials.exception.js';
import { InvalidPasswordResetTokenException } from '../../exceptions/invalid-password-reset-token/invalid-password-reset-token.exception.js';
import { InvalidRefreshTokenException } from '../../exceptions/invalid-refresh-token/invalid-refresh-token.exception.js';
import { IssuedSession } from '../../models/auth-tokens.model.js';
import { LoginAttemptLimiter } from '../../policies/login-attempt-limiter.js';
import {
  IAuthRepository,
  type IssueRefreshTokenOptions,
  type IssueRefreshTokenOutcome,
} from '../../repositories/i.auth.repository.js';
import { IAuthService } from '../i.auth.service.js';

export interface AccessTokenPayload {
  sub: string;
}

@Injectable()
export class AuthService extends IAuthService {
  /** Pedidos de redefinição por usuário: protege a cota de e-mails e o link em uso. */
  public static readonly RESET_MAX_PER_HOUR = 3;
  public static readonly RESET_MAX_PER_DAY = 5;

  /** Janela para tolerar a resposta de renovação perdida (o front tenta de novo em segundos). */
  public static readonly REFRESH_REUSE_GRACE_SECONDS = 60;

  private readonly logger = new Logger(AuthService.name);
  private readonly authRepository: IAuthRepository;
  private readonly usersService: IUsersService;
  private readonly passwordHasher: IPasswordHasher;
  private readonly tokenHasher: ITokenHasher;
  private readonly loginAttemptLimiter: LoginAttemptLimiter;
  private readonly emailService: IEmailService;
  private readonly jwtService: JwtService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;
  private readonly accessTokenTtlSeconds: number;
  private readonly refreshTokenTtlDays: number;
  private readonly passwordResetTtlMinutes: number;
  private readonly appUrl: string;

  public constructor(
    authRepository: IAuthRepository,
    usersService: IUsersService,
    passwordHasher: IPasswordHasher,
    tokenHasher: ITokenHasher,
    loginAttemptLimiter: LoginAttemptLimiter,
    emailService: IEmailService,
    jwtService: JwtService,
    idGenerator: IIdGenerator,
    clock: IClock,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    super();
    this.authRepository = authRepository;
    this.usersService = usersService;
    this.passwordHasher = passwordHasher;
    this.tokenHasher = tokenHasher;
    this.loginAttemptLimiter = loginAttemptLimiter;
    this.emailService = emailService;
    this.jwtService = jwtService;
    this.idGenerator = idGenerator;
    this.clock = clock;
    this.accessTokenTtlSeconds = config.getOrThrow('ACCESS_TOKEN_TTL_SECONDS', { infer: true });
    this.refreshTokenTtlDays = config.getOrThrow('REFRESH_TOKEN_TTL_DAYS', { infer: true });
    this.passwordResetTtlMinutes = config.getOrThrow('PASSWORD_RESET_TTL_MINUTES', {
      infer: true,
    });
    this.appUrl = config.getOrThrow('APP_URL', { infer: true }).replace(/\/$/, '');
  }

  public async login(body: LoginBody, ip: string): Promise<IssuedSession> {
    const email = body.email.trim().toLowerCase();
    const attemptId = await this.loginAttemptLimiter.reserve(email, ip);

    const user = await this.usersService.findActiveByEmail(email);
    if (!user) {
      await this.passwordHasher.simulateCompare(body.password);
      await this.loginAttemptLimiter.registerFailure(attemptId, null);
      throw new InvalidCredentialsException();
    }

    if (!(await this.passwordHasher.compare(body.password, user.hashedPassword))) {
      await this.loginAttemptLimiter.registerFailure(attemptId, user.id);
      throw new InvalidCredentialsException();
    }

    // A sessão só nasce se a senha conferida ainda for a atual (a redefinição pode ter terminado
    // durante a comparação, que é lenta).
    const issued = await this.issueSession(user, { expectedHashedPassword: user.hashedPassword });
    if (issued.outcome !== 'issued') {
      await this.loginAttemptLimiter.registerFailure(attemptId, user.id);
      throw new InvalidCredentialsException();
    }
    await this.loginAttemptLimiter.registerSuccess(attemptId, user.id);
    return issued.session;
  }

  public async refresh(refreshToken: string | null): Promise<IssuedSession> {
    if (!refreshToken) {
      throw new InvalidRefreshTokenException();
    }

    const stored = await this.authRepository.getRefreshTokenByHash(
      this.tokenHasher.hash(refreshToken),
    );
    if (!stored || stored.isExpired(this.clock.now())) {
      throw new InvalidRefreshTokenException();
    }

    const user = await this.usersService.findActiveById(stored.userId);
    if (!user) {
      if (!stored.isRevoked()) await this.authRepository.revokeRefreshTokenIfActive(stored);
      throw new InvalidRefreshTokenException();
    }

    // Troca atômica: revoga o apresentado e grava o novo na mesma transação que trava o usuário,
    // para a redefinição de senha nunca ficar no meio.
    // Token já trocado apresentado de novo é reuso (sinal de roubo: encerra todas as sessões),
    // salvo logo depois da troca, com o substituto nunca usado: a resposta não chegou ao navegador.
    const issued = await this.issueSession(user, {
      rotateFrom: stored.id,
      reuseGraceSeconds: AuthService.REFRESH_REUSE_GRACE_SECONDS,
    });
    if (issued.outcome === 'reused') {
      return this.rejectReuse(stored.userId);
    }
    if (issued.outcome !== 'issued') {
      throw new InvalidRefreshTokenException();
    }
    return issued.session;
  }

  private async rejectReuse(userId: string): Promise<never> {
    this.logger.warn(`Reuso de refresh token detectado para o usuário ${userId}`);
    await this.authRepository.revokeAllRefreshTokens(userId);
    throw new InvalidRefreshTokenException();
  }

  public async logout(refreshToken: string | null): Promise<void> {
    if (refreshToken) {
      await this.authRepository.revokeRefreshTokenByHash(this.tokenHasher.hash(refreshToken));
    }
  }

  public async startPasswordReset(body: StartPasswordResetBody): Promise<void> {
    const user = await this.usersService.findActiveByEmail(body.email);
    if (!user) {
      return; // mesma resposta para e-mail inexistente: não revela quem é cadastrado
    }

    const token = this.tokenHasher.generate();
    const created = await this.authRepository.replacePasswordResetToken(
      {
        id: this.idGenerator.generate(),
        userId: user.id,
        hashedToken: this.tokenHasher.hash(token),
        expiresAt: this.addMinutes(this.passwordResetTtlMinutes),
      },
      { maxPerHour: AuthService.RESET_MAX_PER_HOUR, maxPerDay: AuthService.RESET_MAX_PER_DAY },
    );
    if (!created) {
      // Acima do limite: mesma resposta, sem e-mail (a cota do provedor é pequena).
      this.logger.warn(`Limite de pedidos de redefinição atingido para o usuário ${user.id}`);
      return;
    }

    // O token vai no fragmento (#), que o navegador nunca envia a servidores.
    const resetUrl = `${this.appUrl}/reset-password#token=${encodeURIComponent(token)}`;
    try {
      await this.emailService.sendPasswordReset(user.toSafe(), resetUrl);
    } catch (error) {
      this.logger.error('Falha ao enviar o e-mail de redefinição', error as Error);
    }
  }

  public async completePasswordReset(body: CompletePasswordResetBody): Promise<void> {
    const token = await this.authRepository.getActivePasswordResetTokenByHash(
      this.tokenHasher.hash(body.token),
    );
    if (!token) {
      throw new InvalidPasswordResetTokenException();
    }
    const hashedPassword = await this.passwordHasher.hash(body.newPassword);
    await this.authRepository.completePasswordReset(token, hashedPassword);
  }

  private async issueSession(
    user: User,
    options: IssueRefreshTokenOptions,
  ): Promise<
    | { outcome: 'issued'; session: IssuedSession }
    | { outcome: Exclude<IssueRefreshTokenOutcome, 'issued'> }
  > {
    const refreshToken = this.tokenHasher.generate();
    const refreshTokenExpiresAt = this.addMinutes(this.refreshTokenTtlDays * 24 * 60);
    const outcome = await this.authRepository.issueRefreshToken(
      {
        id: this.idGenerator.generate(),
        userId: user.id,
        hashedToken: this.tokenHasher.hash(refreshToken),
        expiresAt: refreshTokenExpiresAt,
      },
      options,
    );
    if (outcome !== 'issued') {
      return { outcome };
    }

    const payload: AccessTokenPayload = { sub: user.id };
    const accessToken = await this.jwtService.signAsync(payload, {
      expiresIn: this.accessTokenTtlSeconds,
    });

    return {
      outcome: 'issued',
      session: new IssuedSession(
        accessToken,
        this.addMinutes(this.accessTokenTtlSeconds / 60),
        refreshToken,
        refreshTokenExpiresAt,
        user.toSafe(),
      ),
    };
  }

  private addMinutes(minutes: number): Date {
    return new Date(this.clock.now().getTime() + minutes * 60_000);
  }
}
