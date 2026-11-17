import type { LoginAttempt } from '../models/auth-tokens.model.js';

export abstract class ILoginAttemptsRepository {
  public abstract record(attempt: LoginAttempt): Promise<void>;

  /** Falhas do e-mail desde `since`, sem contar as anteriores ao último login bem-sucedido. */
  public abstract countEmailFailuresSince(email: string, since: Date): Promise<number>;

  public abstract countIpFailuresSince(ip: string, since: Date): Promise<number>;
}
