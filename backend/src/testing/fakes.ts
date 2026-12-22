/** Implementações falsas dos contratos, para testes unitários (não entram no build). */
import {
  Account,
  type Appearance,
  CardCompetence,
  type CardCompetenceSetting,
  DEFAULT_APPEARANCE,
  type Institution,
  type PlainPassword,
  type SafeUser,
} from '@financeiro/shared';
import type { AccountChanges, NewAccountData } from '../accounts/mappers/account.mapper.js';
import { IAccountsRepository } from '../accounts/repositories/i.accounts.repository.js';
import {
  PasswordResetToken,
  RefreshToken,
  type LoginAttempt,
  type LoginAttemptLimits,
} from '../auth/models/auth-tokens.model.js';
import {
  IAuthRepository,
  type IssueRefreshTokenOptions,
  type IssueRefreshTokenOutcome,
  type NewToken,
  type PasswordResetLimits,
} from '../auth/repositories/i.auth.repository.js';
import { ILoginAttemptsRepository } from '../auth/repositories/i.login-attempts.repository.js';
import { IClock } from '../clock/i.clock.js';
import { EntityNotFoundException } from '../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { IPasswordHasher } from '../crypto/i.password-hasher.js';
import { IEmailService } from '../email/i.email.service.js';
import type { DigestItem } from '../email/messages/notification-digest.message.js';
import { IIdGenerator } from '../ids/i.id-generator.js';
import { InstitutionArchivedException } from '../institutions/exceptions/institution-archived/institution-archived.exception.js';
import { IInstitutionsService } from '../institutions/services/i.institutions.service.js';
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

  public readonly digests: { to: SafeUser; items: readonly DigestItem[] }[] = [];

  public sendPasswordReset(to: SafeUser, resetUrl: string): Promise<void> {
    this.sent.push({ to, resetUrl });
    return Promise.resolve();
  }

  public sendNotificationDigest(to: SafeUser, items: readonly DigestItem[]): Promise<void> {
    this.digests.push({ to, items });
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

  public listActiveSafe(): Promise<SafeUser[]> {
    return Promise.resolve(
      this.users.filter((user) => user.isActive()).map((user) => user.toSafe()),
    );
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

  public getAppearance(id: string): Promise<Appearance> {
    const user = this.users.find((candidate) => candidate.id === id);
    return Promise.resolve(user?.appearance ?? DEFAULT_APPEARANCE);
  }

  public saveAppearance(_id: string, appearance: Appearance): Promise<Appearance> {
    return Promise.resolve(appearance);
  }

  public getCardCompetence(id: string): Promise<CardCompetenceSetting> {
    const user = this.users.find((candidate) => candidate.id === id);
    return Promise.resolve({ mode: user?.cardCompetence ?? CardCompetence.DUE_MONTH });
  }

  public saveCardCompetence(
    _id: string,
    setting: CardCompetenceSetting,
  ): Promise<CardCompetenceSetting> {
    return Promise.resolve(setting);
  }
}

interface StoredToken extends NewToken {
  revokedAt: Date | null;
  usedAt: Date | null;
  createdAt?: Date;
  replacedBy?: string;
}

export class FakeAuthRepository extends IAuthRepository {
  public readonly refreshTokens: StoredToken[] = [];
  public readonly resetTokens: StoredToken[] = [];
  public readonly passwords = new Map<string, string>();

  public constructor(private readonly clock: FakeClock) {
    super();
  }

  /** Mesma ordem da função SQL: confere o usuário, troca o token e grava o novo. */
  public issueRefreshToken(
    token: NewToken,
    options: IssueRefreshTokenOptions,
  ): Promise<IssueRefreshTokenOutcome> {
    const rotated = options.rotateFrom
      ? this.refreshTokens.find((candidate) => candidate.id === options.rotateFrom)
      : undefined;
    const currentPassword = this.passwords.get(token.userId);
    if (
      options.expectedHashedPassword !== undefined &&
      currentPassword !== undefined &&
      currentPassword !== options.expectedHashedPassword
    ) {
      if (rotated && !rotated.revokedAt) rotated.revokedAt = this.clock.now();
      return Promise.resolve('invalid');
    }
    if (options.rotateFrom !== undefined) {
      if (!rotated) return Promise.resolve('reused');
      if (!rotated.revokedAt) {
        rotated.revokedAt = this.clock.now();
        rotated.replacedBy = token.id;
      } else {
        const graceMs = (options.reuseGraceSeconds ?? 0) * 1000;
        const replacement = this.refreshTokens.find(
          (candidate) => candidate.id === rotated.replacedBy,
        );
        if (
          !replacement ||
          replacement.revokedAt ||
          replacement.replacedBy ||
          rotated.revokedAt.getTime() <= this.clock.now().getTime() - graceMs
        ) {
          return Promise.resolve('reused');
        }
        replacement.revokedAt = this.clock.now();
        replacement.replacedBy = token.id;
      }
    }
    this.refreshTokens.push({ ...token, revokedAt: null, usedAt: null });
    return Promise.resolve('issued');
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

  public replacePasswordResetToken(token: NewToken, limits: PasswordResetLimits): Promise<boolean> {
    const now = this.clock.now().getTime();
    const since = (minutes: number) =>
      this.resetTokens.filter(
        (stored) =>
          stored.userId === token.userId &&
          (stored.createdAt?.getTime() ?? 0) > now - minutes * 60_000,
      ).length;
    if (since(60) >= limits.maxPerHour || since(24 * 60) >= limits.maxPerDay) {
      return Promise.resolve(false);
    }
    for (const stored of this.resetTokens) {
      if (stored.userId === token.userId && !stored.usedAt) stored.usedAt = this.clock.now();
    }
    this.resetTokens.push({
      ...token,
      revokedAt: null,
      usedAt: null,
      createdAt: this.clock.now(),
    });
    return Promise.resolve(true);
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

type StoredLoginAttempt = { -readonly [K in keyof LoginAttempt]: LoginAttempt[K] } & {
  id: string;
  at: Date;
};

export class FakeLoginAttemptsRepository extends ILoginAttemptsRepository {
  public readonly attempts: StoredLoginAttempt[] = [];
  private nextId = 1;

  public constructor(private readonly clock: FakeClock) {
    super();
  }

  /** Síncrona entre o cálculo e o registro, como a função SQL atômica. */
  public reserve(email: string, ip: string, limits: LoginAttemptLimits): Promise<string | null> {
    const failed = (attempt: { succeeded: boolean | null }) => attempt.succeeded !== true;
    const lastSuccess = this.attempts
      .filter((attempt) => attempt.email === email && attempt.succeeded === true)
      .at(-1)?.at;
    const from = lastSuccess && lastSuccess > limits.since ? lastSuccess : limits.since;
    const emailFailures = this.attempts.filter(
      (attempt) => attempt.email === email && failed(attempt) && attempt.at > from,
    ).length;
    const ipFailures = this.attempts.filter(
      (attempt) => attempt.ip === ip && failed(attempt) && attempt.at > limits.since,
    ).length;
    if (emailFailures >= limits.maxEmailFailures || ipFailures >= limits.maxIpFailures) {
      return Promise.resolve(null);
    }
    const id = `attempt-${this.nextId++}`;
    this.attempts.push({ id, email, ip, succeeded: null, userId: null, at: this.clock.now() });
    return Promise.resolve(id);
  }

  public complete(id: string, succeeded: boolean, userId: string | null): Promise<void> {
    const attempt = this.attempts.find((candidate) => candidate.id === id);
    if (attempt && attempt.succeeded === null) {
      attempt.succeeded = succeeded;
      attempt.userId = userId;
    }
    return Promise.resolve();
  }
}

export class FakeInstitutionsService extends IInstitutionsService {
  public readonly institutions: Institution[] = [];

  public list(): Promise<Institution[]> {
    return Promise.resolve([...this.institutions]);
  }

  public getById(id: string): Promise<Institution> {
    const found = this.institutions.find((institution) => institution.id === id);
    if (!found) return Promise.reject(new EntityNotFoundException('a instituição'));
    return Promise.resolve(found);
  }

  public async getActiveById(id: string): Promise<Institution> {
    const found = await this.getById(id);
    if (!found.isActive()) throw new InstitutionArchivedException();
    return found;
  }

  public create(): Promise<Institution> {
    return Promise.reject(new Error('não usado nos testes'));
  }

  public update(): Promise<Institution> {
    return Promise.reject(new Error('não usado nos testes'));
  }
}

/** Repositório de contas em memória, com o mesmo optimistic locking do real. */
export class FakeAccountsRepository extends IAccountsRepository {
  public readonly accounts: Account[] = [];
  private tick = 0;

  public list(): Promise<Account[]> {
    return Promise.resolve([...this.accounts]);
  }

  public findById(id: string): Promise<Account | null> {
    return Promise.resolve(this.accounts.find((account) => account.id === id) ?? null);
  }

  public create(data: NewAccountData): Promise<Account> {
    const account = new Account(
      data.id,
      data.ownerId,
      data.institutionId,
      data.type,
      data.nickname,
      data.openingBalanceCents,
      data.openingBalanceDate,
      data.openingBalanceCents,
      null,
      this.nextTimestamp(),
    );
    this.accounts.push(account);
    return Promise.resolve(account);
  }

  /** Datas de lançamentos por conta, para simular contas com transações. */
  public readonly transactionDates = new Map<string, string[]>();

  public earliestTransactionDate(id: string): Promise<string | null> {
    const dates = [...(this.transactionDates.get(id) ?? [])].sort();
    return Promise.resolve(dates[0] ?? null);
  }

  public update(
    id: string,
    changes: AccountChanges,
    expectedUpdatedAt: string,
  ): Promise<Account | null> {
    const index = this.accounts.findIndex(
      (account) => account.id === id && account.updatedAt === expectedUpdatedAt,
    );
    const current = this.accounts[index];
    if (!current) return Promise.resolve(null);
    const archivedAt =
      changes.archivedAt === undefined
        ? current.archivedAt
        : (changes.archivedAt?.toISOString() ?? null);
    const updated = new Account(
      current.id,
      changes.ownerId === undefined ? current.ownerId : changes.ownerId,
      changes.institutionId ?? current.institutionId,
      changes.type ?? current.type,
      changes.nickname ?? current.nickname,
      changes.openingBalanceCents ?? current.openingBalanceCents,
      changes.openingBalanceDate ?? current.openingBalanceDate,
      changes.openingBalanceCents ?? current.balanceCents,
      archivedAt,
      this.nextTimestamp(),
    );
    this.accounts[index] = updated;
    return Promise.resolve(updated);
  }

  private nextTimestamp(): string {
    return new Date(Date.UTC(2026, 10, 22, 12, 0, this.tick++)).toISOString();
  }
}
