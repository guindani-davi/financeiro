import type { PasswordResetToken, RefreshToken } from '../models/auth-tokens.model.js';

/** issued: gravado; reused: o token a trocar já estava revogado; invalid: usuário arquivado ou senha trocada. */
export type IssueRefreshTokenOutcome = 'issued' | 'reused' | 'invalid';

export interface IssueRefreshTokenOptions {
  readonly rotateFrom?: string;
  readonly expectedHashedPassword?: string;
  /**
   * Segundos em que o `rotateFrom` já trocado ainda é aceito, se o substituto nunca foi usado
   * (a resposta da troca não chegou ao navegador). Fora disso, é reuso.
   */
  readonly reuseGraceSeconds?: number;
}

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
  /**
   * Grava o refresh token novo numa transação que trava o usuário (a mesma da redefinição de
   * senha). `rotateFrom` revoga o token trocado; `expectedHashedPassword` exige que a senha não
   * tenha mudado desde a conferência do login.
   */
  public abstract issueRefreshToken(
    token: NewToken,
    options: IssueRefreshTokenOptions,
  ): Promise<IssueRefreshTokenOutcome>;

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
