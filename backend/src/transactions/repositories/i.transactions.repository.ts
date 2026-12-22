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
  readonly categoryId?: string;
  /** Valor do lançamento, sem sinal. */
  readonly amountMinCents?: number;
  readonly amountMaxCents?: number;
  readonly personId?: string;
  /** Já escapado para `ILIKE` (`%`, `_` e `\`). */
  readonly search?: string;
}

export interface TransactionPage {
  readonly records: readonly TransactionRecord[];
  readonly total: number;
  /** Soma (com sinal) de tudo o que o filtro encontrou. */
  readonly sumCents: number;
}

/** O que de uma transação está ligado a reembolsos (UC-42). */
export interface RefundLinkedIds {
  /** A transação é um reembolso com vínculos. */
  readonly hasRefundLinks: boolean;
  /** Os itens pedidos que algum reembolso abate. */
  readonly linkedItemIds: readonly string[];
  /** As partes pedidas que receberam reembolso ou têm baixa (UC-43). */
  readonly settledShareIds: readonly string[];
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

  /**
   * As outras parcelas da mesma compra (UC-18), pelo identificador da compra. Fora de
   * parcelamento, nenhuma.
   */
  public abstract installmentSiblingIds(id: string): Promise<string[]>;

  public abstract refundLinkedIds(
    id: string,
    itemIds: readonly string[],
    shareIds: readonly string[],
  ): Promise<RefundLinkedIds>;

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
