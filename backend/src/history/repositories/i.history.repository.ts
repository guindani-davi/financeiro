import type { AuditRow } from '../policies/history-events.js';

/** Alvo do histórico: o próprio registro (`id`) ou os filhos cuja coluna `parent` vale `id`. */
export interface HistoryTarget {
  readonly table_name: string;
  readonly id: string;
  readonly parent?: string;
}

export abstract class IHistoryRepository {
  /** Do mais recente ao mais antigo, até 200 linhas. */
  public abstract history(targets: readonly HistoryTarget[]): Promise<AuditRow[]>;

  /** O contrato de financiamento da conta, se houver. */
  public abstract contractIdOf(accountId: string): Promise<string | null>;
}
