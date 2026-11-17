import type { SafeUser } from '@financeiro/shared';

/** Sessão ativa no navegador. O refresh token nunca passa por aqui (fica no cookie HttpOnly). */
export class Session {
  public constructor(
    public readonly accessToken: string,
    public readonly accessTokenExpiresAt: Date,
    public readonly user: SafeUser,
  ) {}
}
