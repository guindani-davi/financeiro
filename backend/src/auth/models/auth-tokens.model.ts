import type { SafeUser } from '@financeiro/shared';

export class RefreshToken {
  public constructor(
    public readonly id: string,
    public readonly userId: string,
    public readonly expiresAt: Date,
    public readonly revokedAt: Date | null,
  ) {}

  public isExpired(now: Date): boolean {
    return this.expiresAt.getTime() <= now.getTime();
  }

  public isRevoked(): boolean {
    return this.revokedAt !== null;
  }
}

export class PasswordResetToken {
  public constructor(
    public readonly id: string,
    public readonly userId: string,
  ) {}
}

/** Resultado de login e refresh. O controller separa o que vai no corpo e o que vai no cookie. */
export class IssuedSession {
  public constructor(
    public readonly accessToken: string,
    public readonly accessTokenExpiresAt: Date,
    public readonly refreshToken: string,
    public readonly refreshTokenExpiresAt: Date,
    public readonly user: SafeUser,
  ) {}
}

export interface LoginAttempt {
  readonly email: string;
  readonly ip: string;
  /** Nulo enquanto a senha está sendo conferida (conta como falha). */
  readonly succeeded: boolean | null;
  readonly userId: string | null;
}

export interface LoginAttemptLimits {
  readonly since: Date;
  readonly maxEmailFailures: number;
  readonly maxIpFailures: number;
}
