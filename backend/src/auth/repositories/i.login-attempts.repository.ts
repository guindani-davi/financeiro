import type { LoginAttemptLimits } from '../models/auth-tokens.model.js';

export abstract class ILoginAttemptsRepository {
  /**
   * Reserva a tentativa de forma atômica se o e-mail e o IP estiverem abaixo dos limites.
   * Falhas do e-mail contam desde `since`, sem as anteriores ao último login bem-sucedido; as
   * tentativas em andamento contam como falha. Devolve o id da tentativa, ou null se bloqueou
   * (sem gravar nada).
   */
  public abstract reserve(
    email: string,
    ip: string,
    limits: LoginAttemptLimits,
  ): Promise<string | null>;

  /** Grava o resultado de uma tentativa reservada. */
  public abstract complete(id: string, succeeded: boolean, userId: string | null): Promise<void>;
}
