import { AccountType, ConnectionStatus, Money } from '@financeiro/shared';
import type { PluggyAccount, PluggyItem } from '../../pluggy/i.pluggy.client.js';

/** Status do item do Pluggy que indicam conexão quebrada (pede ação do usuário). */
const ERROR_STATUSES = new Set(['LOGIN_ERROR', 'OUTDATED', 'WAITING_USER_INPUT']);

/** Tipo de conta do app que corresponde à conta do Pluggy; `null` se não houver. */
export function suggestedAccountType(account: PluggyAccount): AccountType | null {
  if (account.type === 'CREDIT') return AccountType.CREDIT_CARD;
  if (account.type === 'BANK') return AccountType.CHECKING;
  return null;
}

/**
 * Saldo no sinal do app, em centavos. No cartão o Pluggy dá o valor devido positivo; no app,
 * devido é negativo (G14).
 */
export function balanceInAppSign(account: PluggyAccount): number {
  const cents = Money.parse(account.balance.toFixed(2))?.toCents() ?? 0;
  return account.type === 'CREDIT' ? -cents : cents;
}

/** Últimos 4 dígitos do número, para reconhecer a conta sem mostrar o número inteiro. */
export function numberSuffix(account: PluggyAccount): string {
  const digits = (account.number ?? '').replace(/\D/g, '');
  return digits.slice(-4);
}

export function connectionStatusOf(item: PluggyItem, now: Date): ConnectionStatus {
  if (item.consentExpiresAt && new Date(item.consentExpiresAt).getTime() <= now.getTime()) {
    return ConnectionStatus.EXPIRED;
  }
  return ERROR_STATUSES.has(item.status) ? ConnectionStatus.ERROR : ConnectionStatus.ACTIVE;
}
