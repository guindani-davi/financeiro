import type { AdjustmentDirection, ManualTransactionType } from '../enums/transaction-type.enum.js';
import type { SplitShare, Transaction, TransactionItem } from '../models/transaction.model.js';
import type { PaginatedResponse } from '../../common/api/api-response.js';

export const TRANSACTION_DESCRIPTION_MAX_LENGTH = 200;
export const TRANSACTION_ITEM_NOTES_MAX_LENGTH = 500;
export const TRANSACTION_ITEMS_MAX = 50;
export const TRANSACTIONS_PAGE_LIMIT_MAX = 100;
export const INSTALLMENTS_MAX = 48;

export interface TransactionItemBody {
  /** Na edição, o id de um item que já existe: ele mantém o id (e os reembolsos vinculados). */
  id?: TransactionItem['id'];
  subcategoryId: TransactionItem['subcategoryId'];
  /** Maior que zero. */
  amountCents: TransactionItem['amountCents'];
  notes?: string | null;
  /** Rateio (UC-41): só em despesa e fora da mesada; a soma não passa do item. */
  shares?: SplitShare[];
}

/**
 * Lançamento manual. O valor vai sem sinal: o tipo decide (despesa sai, receita entra) e, no
 * ajuste, `adjustmentDirection` diz se aumenta ou diminui o saldo.
 */
export interface CreateTransactionBody {
  accountId: Transaction['accountId'];
  type: ManualTransactionType;
  transactionDate: Transaction['transactionDate'];
  /** Competência. No cartão é ignorada: sai da fatura e da escolha do dono do cartão. */
  referenceMonth: Transaction['referenceMonth'];
  /** Cartão: a fatura (`AAAA-MM-01`, mês do vencimento). Sem ela, sai da data da compra. */
  billMonth?: string;
  /** Maior que zero. */
  amountCents: number;
  description: Transaction['description'];
  /** Obrigatório no ajuste; proibido nos outros tipos. */
  adjustmentDirection?: AdjustmentDirection;
  /** Obrigatório (1 ou mais) em despesa e receita; vazio no ajuste. */
  items: TransactionItemBody[];
  /**
   * Compra parcelada no cartão (UC-18): cria as parcelas de uma vez, uma por fatura, a partir
   * da fatura informada. Só em despesa de cartão; de 2 a 48.
   */
  installmentCount?: number;
}

export interface UpdateTransactionBody extends CreateTransactionBody {
  updatedAt: Transaction['updatedAt'];
}

/** Filtros da lista (query string). */
export interface ListTransactionsQuery {
  /** `AAAA-MM-01`. */
  referenceMonth?: string;
  dateFrom?: string;
  dateTo?: string;
  accountId?: string;
  /** Id do usuário dono ou `shared` (contas do casal). */
  owner?: string;
  type?: Transaction['type'];
  subcategoryId?: string;
  /** Algum item numa subcategoria desta categoria. */
  categoryId?: string;
  /** Valor do lançamento, sem sinal, em centavos. */
  amountMinCents?: number;
  amountMaxCents?: number;
  /** Alguma pessoa (terceiro) com parte num item. */
  personId?: string;
  /** Texto na descrição. */
  search?: string;
  page?: number;
  limit?: number;
}

/** A lista de lançamentos, com a soma (com sinal) de tudo o que o filtro encontrou. */
export interface TransactionListResponse extends PaginatedResponse<Transaction> {
  sumCents: number;
}

export interface ReclassifySubcategoryBody {
  targetSubcategoryId: string;
}

export interface ReclassifySubcategoryResponse {
  /** Quantos itens mudaram de subcategoria. */
  moved: number;
}
