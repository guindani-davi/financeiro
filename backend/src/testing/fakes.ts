/** Implementações falsas dos contratos, para testes unitários (não entram no build). */
import type { PlainPassword, SafeUser } from '@financeiro/shared';
import {
  PasswordResetToken,
  RefreshToken,
  type LoginAttempt,
} from '../auth/models/auth-tokens.model.js';
import { IAuthRepository, type NewToken } from '../auth/repositories/i.auth.repository.js';
import { ILoginAttemptsRepository } from '../auth/repositories/i.login-attempts.repository.js';
import { IClock } from '../clock/i.clock.js';
import { IPasswordHasher } from '../crypto/i.password-hasher.js';
import { IEmailService } from '../email/i.email.service.js';
import { IIdGenerator } from '../ids/i.id-generator.js';
import { User } from '../users/models/user.model.js';
import { type CreateUserInput, IUsersService } from '../users/services/i.users.service.js';

export class FakeClock extends IClock {
  public current = new Date('2026-11-16T12:00:00.000Z');

  public now(): Date {
    return new Date(this.current);
  }

  public advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}

export class SequentialIdGenerator extends IIdGenerator {
  private next = 1;

  public generate(): string {
    return `00000000-0000-7000-8000-${String(this.next++).padStart(12, '0')}`;
  }
}

/** "Hash" reversível e instantâneo: `hashed:<senha>`. */
export class FakePasswordHasher extends IPasswordHasher {
  public simulatedCompares = 0;

  public hash(password: PlainPassword): Promise<string> {
    return Promise.resolve(`hashed:${password}`);
  }

  public compare(password: PlainPassword, hashedPassword: string): Promise<boolean> {
    return Promise.resolve(hashedPassword === `hashed:${password}`);
  }

  public simulateCompare(): Promise<void> {
    this.simulatedCompares++;
    return Promise.resolve();
  }
}

export class FakeEmailService extends IEmailService {
  public readonly sent: { to: SafeUser; resetUrl: string }[] = [];

  public sendPasswordReset(to: SafeUser, resetUrl: string): Promise<void> {
    this.sent.push({ to, resetUrl });
    return Promise.resolve();
  }
}

export class FakeUsersService extends IUsersService {
  public readonly users: User[] = [];

  public getSafeById(id: string): Promise<SafeUser> {
    const user = this.users.find((candidate) => candidate.id === id && candidate.isActive());
    if (!user) throw new Error('not found');
    return Promise.resolve(user.toSafe());
  }

  public findActiveById(id: string): Promise<User | null> {
    return Promise.resolve(
      this.users.find((candidate) => candidate.id === id && candidate.isActive()) ?? null,
    );
  }

  public findActiveByEmail(email: string): Promise<User | null> {
    return Promise.resolve(
      this.users.find(
        (candidate) => candidate.email === email.toLowerCase() && candidate.isActive(),
      ) ?? null,
    );
  }

  public create(input: CreateUserInput): Promise<SafeUser> {
    const user = new User(
      `user-${this.users.length + 1}`,
      input.name,
      input.email.toLowerCase(),
      `hashed:${input.password}`,
      null,
    );
    this.users.push(user);
    return Promise.resolve(user.toSafe());
  }
}

interface StoredToken extends NewToken {
  revokedAt: Date | null;
  usedAt: Date | null;
}

export class FakeAuthRepository extends IAuthRepository {
  public readonly refreshTokens: StoredToken[] = [];
  public readonly resetTokens: StoredToken[] = [];
  public readonly passwords = new Map<string, string>();

  public constructor(private readonly clock: FakeClock) {
    super();
  }

  public storeRefreshToken(token: NewToken): Promise<void> {
    this.refreshTokens.push({ ...token, revokedAt: null, usedAt: null });
    return Promise.resolve();
  }

  public getRefreshTokenByHash(hashedToken: string): Promise<RefreshToken | null> {
    const found = this.refreshTokens.find((token) => token.hashedToken === hashedToken);
    return Promise.resolve(
      found ? new RefreshToken(found.id, found.userId, found.expiresAt, found.revokedAt) : null,
    );
  }

  public revokeRefreshTokenIfActive(token: RefreshToken): Promise<boolean> {
    const found = this.refreshTokens.find((candidate) => candidate.id === token.id);
    if (!found || found.revokedAt) return Promise.resolve(false);
    found.revokedAt = this.clock.now();
    return Promise.resolve(true);
  }

  public revokeRefreshTokenByHash(hashedToken: string): Promise<void> {
    const found = this.refreshTokens.find((token) => token.hashedToken === hashedToken);
    if (found && !found.revokedAt) found.revokedAt = this.clock.now();
    return Promise.resolve();
  }

  public revokeAllRefreshTokens(userId: string): Promise<void> {
    for (const token of this.refreshTokens) {
      if (token.userId === userId && !token.revokedAt) token.revokedAt = this.clock.now();
    }
    return Promise.resolve();
  }

  public storePasswordResetToken(token: NewToken): Promise<void> {
    this.resetTokens.push({ ...token, revokedAt: null, usedAt: null });
    return Promise.resolve();
  }

  public invalidatePasswordResetTokens(userId: string): Promise<void> {
    for (const token of this.resetTokens) {
      if (token.userId === userId && !token.usedAt) token.usedAt = this.clock.now();
    }
    return Promise.resolve();
  }

  public getActivePasswordResetTokenByHash(
    hashedToken: string,
  ): Promise<PasswordResetToken | null> {
    const found = this.resetTokens.find(
      (token) =>
        token.hashedToken === hashedToken &&
        !token.usedAt &&
        token.expiresAt.getTime() > this.clock.now().getTime(),
    );
    return Promise.resolve(found ? new PasswordResetToken(found.id, found.userId) : null);
  }

  public async completePasswordReset(
    token: PasswordResetToken,
    hashedPassword: string,
  ): Promise<void> {
    const found = this.resetTokens.find((candidate) => candidate.id === token.id);
    if (found) found.usedAt = this.clock.now();
    this.passwords.set(token.userId, hashedPassword);
    await this.revokeAllRefreshTokens(token.userId);
  }

  public activeRefreshTokens(userId: string): number {
    return this.refreshTokens.filter((token) => token.userId === userId && !token.revokedAt).length;
  }
}

export class FakeLoginAttemptsRepository extends ILoginAttemptsRepository {
  public readonly attempts: (LoginAttempt & { at: Date })[] = [];

  public constructor(private readonly clock: FakeClock) {
    super();
  }

  public record(attempt: LoginAttempt): Promise<void> {
    this.attempts.push({ ...attempt, at: this.clock.now() });
    return Promise.resolve();
  }

  public countEmailFailuresSince(email: string, since: Date): Promise<number> {
    const lastSuccess = this.attempts
      .filter((attempt) => attempt.email === email && attempt.succeeded)
      .at(-1)?.at;
    const from = lastSuccess && lastSuccess > since ? lastSuccess : since;
    return Promise.resolve(
      this.attempts.filter(
        (attempt) => attempt.email === email && !attempt.succeeded && attempt.at > from,
      ).length,
    );
  }

  public countIpFailuresSince(ip: string, since: Date): Promise<number> {
    return Promise.resolve(
      this.attempts.filter(
        (attempt) => attempt.ip === ip && !attempt.succeeded && attempt.at > since,
      ).length,
    );
  }
}
