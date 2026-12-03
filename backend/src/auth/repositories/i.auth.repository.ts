import type { PasswordResetToken, RefreshToken } from '../models/auth-tokens.model.js';

export interface PasswordResetLimits {
  readonly maxPerHour: number;
  readonly maxPerDay: number;
}

export interface NewToken {
  readonly id: string;
  readonly userId: string;
  readonly hashedToken: string;
  readonly expiresAt: Date;
}

/** Tokens de sessão e de redefinição de senha. Sempre recebe e grava só o hash. */
export abstract class IAuthRepository {
  public abstract storeRefreshToken(token: NewToken): Promise<void>;

  /** Procura em qualquer estado (ativo, revogado ou expirado), para detectar reuso. */
  public abstract getRefreshTokenByHash(hashedToken: string): Promise<RefreshToken | null>;

  /** Revoga só se ainda estiver ativo. `false` quando outra requisição já usou o token. */
  public abstract revokeRefreshTokenIfActive(token: RefreshToken): Promise<boolean>;

  public abstract revokeRefreshTokenByHash(hashedToken: string): Promise<void>;

  public abstract revokeAllRefreshTokens(userId: string): Promise<void>;

  /**
   * Invalida os links anteriores e guarda o novo, numa transação, só se o usuário estiver abaixo
   * dos limites de pedidos por hora e por dia. Devolve false (sem mudar nada) acima deles.
   */
  public abstract replacePasswordResetToken(
    token: NewToken,
    limits: PasswordResetLimits,
  ): Promise<boolean>;

  public abstract getActivePasswordResetTokenByHash(
    hashedToken: string,
  ): Promise<PasswordResetToken | null>;

  /** Troca a senha, consome o token e revoga as sessões numa única transação. */
  public abstract completePasswordReset(
    token: PasswordResetToken,
    hashedPassword: string,
  ): Promise<void>;
}
