import { Injectable } from '@nestjs/common';
import { IClock } from '../../clock/i.clock.js';
import { TooManyLoginAttemptsException } from '../exceptions/too-many-login-attempts/too-many-login-attempts.exception.js';
import { ILoginAttemptsRepository } from '../repositories/i.login-attempts.repository.js';

/**
 * Bloqueia força bruta: no máximo 5 falhas por e-mail e 20 por IP a cada 15 minutos.
 * Um login bem-sucedido zera a contagem do e-mail.
 * Fica no banco (e não em memória) porque cada função da Vercel tem a própria memória.
 */
@Injectable()
export class LoginAttemptLimiter {
  public static readonly WINDOW_MINUTES = 15;
  public static readonly MAX_FAILURES_PER_EMAIL = 5;
  public static readonly MAX_FAILURES_PER_IP = 20;

  private readonly repository: ILoginAttemptsRepository;
  private readonly clock: IClock;

  public constructor(repository: ILoginAttemptsRepository, clock: IClock) {
    this.repository = repository;
    this.clock = clock;
  }

  public async assertAllowed(email: string, ip: string): Promise<void> {
    const since = new Date(
      this.clock.now().getTime() - LoginAttemptLimiter.WINDOW_MINUTES * 60_000,
    );
    const [emailFailures, ipFailures] = await Promise.all([
      this.repository.countEmailFailuresSince(email, since),
      this.repository.countIpFailuresSince(ip, since),
    ]);
    if (
      emailFailures >= LoginAttemptLimiter.MAX_FAILURES_PER_EMAIL ||
      ipFailures >= LoginAttemptLimiter.MAX_FAILURES_PER_IP
    ) {
      throw new TooManyLoginAttemptsException();
    }
  }

  public registerFailure(email: string, ip: string, userId: string | null): Promise<void> {
    return this.repository.record({ email, ip, succeeded: false, userId });
  }

  public registerSuccess(email: string, ip: string, userId: string): Promise<void> {
    return this.repository.record({ email, ip, succeeded: true, userId });
  }
}
