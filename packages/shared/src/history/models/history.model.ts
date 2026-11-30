/** Registros que têm "Histórico" (UC-63). */
export enum HistoryKind {
  /** Lançamento, com os itens. */
  TRANSACTION = 'transaction',
  /** Transferência: as duas pontas. */
  TRANSFER = 'transfer',
  ACCOUNT = 'account',
  /** Reserva, com os vínculos. */
  RESERVE = 'reserve',
  /** Caixinha (conta de investimento): movimentos e retratos. */
  INVESTMENT = 'investment',
  /** Financiamento (conta): contrato, parcelas e amortizações extras. */
  FINANCING = 'financing',
}

/** O que aconteceu num evento do histórico. */
export enum HistoryAction {
  CREATED = 'created',
  UPDATED = 'updated',
  DELETED = 'deleted',
  RESTORED = 'restored',
}

/** Uma mudança dentro do evento, já em português e formatada (R$, datas, nomes). */
export interface HistoryChange {
  /** Ex.: "Descrição", "Item Mercado", "Retrato de 31/10/2026". */
  subject: string;
  /** Nulo quando o valor não existia (criação). */
  before: string | null;
  /** Nulo quando o valor deixou de existir (exclusão). */
  after: string | null;
}

/** O que uma pessoa fez num momento (uma gravação pode mexer em várias linhas). */
export interface HistoryEvent {
  /** ISO 8601. */
  occurredAt: string;
  /** Nulo em registros criados por script. */
  userName: string | null;
  action: HistoryAction;
  changes: HistoryChange[];
}
