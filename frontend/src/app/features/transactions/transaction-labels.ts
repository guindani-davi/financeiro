import { TransactionType } from '@financeiro/shared';

export const TRANSACTION_TYPE_LABELS: Readonly<Record<TransactionType, string>> = {
  [TransactionType.EXPENSE]: 'Despesa',
  [TransactionType.INCOME]: 'Receita',
  [TransactionType.TRANSFER]: 'Transferência',
  [TransactionType.ADJUSTMENT]: 'Ajuste',
  [TransactionType.CARD_BILL_PAYMENT]: 'Pagamento de fatura',
  [TransactionType.INVESTMENT_DEPOSIT]: 'Aplicação',
  [TransactionType.INVESTMENT_WITHDRAWAL]: 'Resgate',
  [TransactionType.REFUND]: 'Estorno',
};

/** Tipos que o formulário de transação edita; os outros chegam do banco. */
export const EDITABLE_TRANSACTION_TYPES: ReadonlySet<TransactionType> = new Set([
  TransactionType.EXPENSE,
  TransactionType.INCOME,
  TransactionType.ADJUSTMENT,
]);

const DATE_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  timeZone: 'UTC',
});

/** "seg., 10 de nov." a partir de `AAAA-MM-DD`. */
export function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return DATE_FORMATTER.format(new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)));
}
