/** Item do Pluggy (um banco conectado no Meu Pluggy), só com o que o app usa. */
export interface PluggyItem {
  readonly id: string;
  /** `UPDATED`, `UPDATING`, `LOGIN_ERROR`, `OUTDATED`... */
  readonly status: string;
  readonly executionStatus: string | null;
  readonly consentExpiresAt: string | null;
  readonly lastUpdatedAt: string | null;
}

/** Conta do Pluggy, só com o que o app usa. */
export interface PluggyAccount {
  readonly id: string;
  /** `BANK` ou `CREDIT`. */
  readonly type: string;
  /** `CHECKING_ACCOUNT`, `SAVINGS_ACCOUNT`, `CREDIT_CARD`... */
  readonly subtype: string | null;
  readonly name: string;
  readonly number: string | null;
  /** Saldo no sinal do Pluggy (cartão: valor devido positivo). */
  readonly balance: number;
}

/**
 * API do Pluggy (https://api.pluggy.ai). Só o back-end chama; as credenciais são de cada
 * usuário. As falhas viram exceções de domínio (credenciais inválidas, item inexistente,
 * Pluggy fora do ar).
 */
export abstract class IPluggyClient {
  /** Troca Client ID + Secret por uma apiKey (vale 2 horas). */
  public abstract authenticate(clientId: string, clientSecret: string): Promise<string>;

  public abstract getItem(apiKey: string, itemId: string): Promise<PluggyItem>;

  public abstract listAccounts(apiKey: string, itemId: string): Promise<PluggyAccount[]>;
}
