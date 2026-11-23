import type { AccountType } from '../../accounts/enums/account-type.enum.js';

export enum ConnectionStatus {
  ACTIVE = 'active',
  /** O Pluggy respondeu erro na última leitura. */
  ERROR = 'error',
  /** O consentimento de 1 ano venceu: refazer a autorização no painel do Pluggy. */
  EXPIRED = 'expired',
}

/** Situação das credenciais do usuário (o secret nunca sai da API). */
export interface PluggyCredentialsStatus {
  configured: boolean;
  clientId: string | null;
  /** ISO 8601 da última gravação, para o optimistic locking e para exibir. */
  updatedAt: string | null;
}

/** Um banco conectado no Meu Pluggy (um item do Pluggy) de um usuário. */
export interface OpenFinanceConnection {
  id: string;
  externalItemId: string;
  institutionId: string;
  status: ConnectionStatus;
  /** ISO 8601; quando o consentimento de 1 ano vence. */
  consentExpiresAt: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  updatedAt: string;
}

/** Conta como o Pluggy a entrega, com o vínculo atual no app (lida na hora, não gravada). */
export interface ProviderAccount {
  externalId: string;
  /** Tipo do app sugerido (conta corrente, cartão...); `null` se não houver equivalente. */
  suggestedType: AccountType | null;
  /** Nome que o banco dá à conta (ex.: "Conta corrente", "Mastercard Platinum"). */
  name: string;
  /** Últimos dígitos do número, para reconhecer a conta. */
  numberSuffix: string;
  /** Saldo no banco, já no sinal do app (cartão: devido negativo), em centavos. */
  balanceCents: number;
  /** Conta do app vinculada; `null` = não importada. */
  linkedAccountId: string | null;
}
