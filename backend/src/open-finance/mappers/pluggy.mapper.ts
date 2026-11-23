import {
  AccountType,
  BankStatus,
  ConnectionStatus,
  Money,
  ReviewStatus,
  TransactionType,
} from '@financeiro/shared';
import type { PluggyAccount, PluggyItem, PluggyTransaction } from '../../pluggy/i.pluggy.client.js';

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

/** Linha para `upsert_open_finance_transactions` (colunas do banco). */
export interface ImportedTransactionRow {
  readonly id: string;
  readonly external_id: string;
  readonly transaction_date: string;
  readonly reference_month: string;
  readonly amount_cents: number;
  readonly type: TransactionType;
  readonly description: string;
  readonly bank_status: BankStatus;
  readonly counterparty: {
    name: string | null;
    documentType: string | null;
    document: string | null;
  } | null;
  readonly provider_category: string | null;
  readonly provider_category_id: string | null;
  readonly operation_type: string | null;
  /** O que as regras decidiram (UC-22); sem regra, `pending` e nenhum item. */
  readonly review_status: ReviewStatus;
  readonly items: readonly { id: string; subcategory_id: string; amount_cents: number }[];
}

const DESCRIPTION_MAX_LENGTH = 200;
const PLUGGY_CREDIT_CARD_PAYMENT = '05100000';
const PLUGGY_INVESTMENTS = '03000000';

/** Dia (`AAAA-MM-DD`) de um instante, no fuso de São Paulo. */
export function dateInSaoPaulo(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(instant);
}

/** Soma dias a uma data `AAAA-MM-DD`. */
export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/**
 * Tipo sugerido pelo `operationType`/categoria do Pluggy (16.6). `amountCents` já está no sinal
 * do app.
 */
export function suggestedTransactionType(
  transaction: PluggyTransaction,
  amountCents: number,
): TransactionType {
  const operation = transaction.operationType ?? '';
  if (operation === 'PAGAMENTO_FATURA' || transaction.categoryId === PLUGGY_CREDIT_CARD_PAYMENT) {
    return TransactionType.CARD_BILL_PAYMENT;
  }
  if (operation === 'ESTORNO') return TransactionType.REFUND;
  if (
    operation !== 'RENDIMENTO_APLIC_FINANCEIRA' &&
    (operation === 'RESGATE_APLIC_FINANCEIRA' ||
      operation.startsWith('APLICACAO') ||
      transaction.categoryId === PLUGGY_INVESTMENTS)
  ) {
    return amountCents > 0
      ? TransactionType.INVESTMENT_WITHDRAWAL
      : TransactionType.INVESTMENT_DEPOSIT;
  }
  return amountCents < 0 ? TransactionType.EXPENSE : TransactionType.INCOME;
}

/**
 * Transação do Pluggy → linha do app. `null` quando não dá para importar (valor zero ou data
 * inválida). No cartão o sinal é invertido (G14) e a competência é a da fatura prevista.
 */
export function toImportedTransaction(
  transaction: PluggyTransaction,
  account: Pick<PluggyAccount, 'type'>,
  id: string,
): ImportedTransactionRow | null {
  const instant = new Date(transaction.date);
  const cents = Money.parse(transaction.amount.toFixed(2))?.toCents() ?? 0;
  if (Number.isNaN(instant.getTime()) || cents === 0) return null;

  const isCredit = account.type === 'CREDIT';
  const amountCents = isCredit ? -cents : cents;
  const transactionDate = dateInSaoPaulo(instant);
  const billMonth =
    isCredit && /^\d{4}-\d{2}/.test(transaction.billForecastDate ?? '')
      ? transaction.billForecastDate!.slice(0, 7)
      : null;
  const description =
    transaction.description.replace(/\s+/g, ' ').trim().slice(0, DESCRIPTION_MAX_LENGTH) ||
    'Sem descrição';
  // A outra ponta: quem recebeu, se o dinheiro saiu; quem pagou, se entrou.
  const party = amountCents < 0 ? transaction.receiver : transaction.payer;

  return {
    id,
    external_id: transaction.id,
    transaction_date: transactionDate,
    reference_month: `${billMonth ?? transactionDate.slice(0, 7)}-01`,
    amount_cents: amountCents,
    type: suggestedTransactionType(transaction, amountCents),
    description,
    bank_status: transaction.status === 'PENDING' ? BankStatus.PENDING : BankStatus.POSTED,
    counterparty: party && (party.name || party.document) ? party : null,
    provider_category: transaction.category,
    provider_category_id: transaction.categoryId,
    operation_type: transaction.operationType,
    review_status: ReviewStatus.PENDING,
    items: [],
  };
}
