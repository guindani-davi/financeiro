import type { TransactionData } from '../mappers/transaction.mapper.js';
import type { TransactionRecord } from '../models/transaction-record.js';

/** Filtros já validados, no formato da função `list_transactions`. */
export interface TransactionFilters {
  readonly referenceMonth?: string;
  readonly dateFrom?: string;
  readonly dateTo?: string;
  readonly accountId?: string;
  readonly owner?: string;
  readonly type?: string;
  readonly subcategoryId?: string;
  readonly reviewStatus?: string;
  /** Já escapado para `ILIKE` (`%`, `_` e `\`). */
  readonly search?: string;
}

export interface TransactionPage {
  readonly records: readonly TransactionRecord[];
  readonly total: number;
}

export abstract class ITransactionsRepository {
  /** Só as linhas visíveis para `viewerId` (UC-17); os itens ainda vêm completos. */
  public abstract list(
    filters: TransactionFilters,
    viewerId: string,
    page: number,
    limit: number,
  ): Promise<TransactionPage>;

  /** Inclusive arquivada; `null` se não existe. */
  public abstract findById(id: string): Promise<TransactionRecord | null>;

  public abstract create(data: TransactionData, actorId: string): Promise<void>;

  /** `false` = alguém alterou (ou arquivou) desde `expectedUpdatedAt`. */
  public abstract update(
    data: TransactionData,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<boolean>;

  /** `false` = alguém alterou desde `expectedUpdatedAt`. */
  public abstract archive(id: string, expectedUpdatedAt: string, actorId: string): Promise<boolean>;
}
