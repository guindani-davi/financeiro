import type { ReviewStatus } from '../enums/transaction-status.enum.js';
import type {
  AdjustmentDirection,
  ManualTransactionType,
  ReviewTransactionType,
} from '../enums/transaction-type.enum.js';
import type { SplitShare, Transaction, TransactionItem } from '../models/transaction.model.js';

export const TRANSACTION_DESCRIPTION_MAX_LENGTH = 200;
export const TRANSACTION_ITEM_NOTES_MAX_LENGTH = 500;
export const TRANSACTION_ITEMS_MAX = 50;
export const TRANSACTIONS_PAGE_LIMIT_MAX = 100;
export const REVIEW_BATCH_MAX = 100;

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
  referenceMonth: Transaction['referenceMonth'];
  /** Maior que zero. */
  amountCents: number;
  description: Transaction['description'];
  /** Obrigatório no ajuste; proibido nos outros tipos. */
  adjustmentDirection?: AdjustmentDirection;
  /** Obrigatório (1 ou mais) em despesa e receita; vazio no ajuste. */
  items: TransactionItemBody[];
}

export interface UpdateTransactionBody extends CreateTransactionBody {
  updatedAt: Transaction['updatedAt'];
}

/**
 * Revisão de uma transação importada (UC-23). Conta, data e valor vêm do banco e não mudam
 * (G12); o tipo precisa combinar com o sinal (despesa sai, receita entra). Despesa e receita
 * levam itens somando o valor; os outros tipos, nenhum. Vale também para reeditar uma já revisada.
 */
export interface ReviewTransactionBody {
  type: ReviewTransactionType;
  referenceMonth: Transaction['referenceMonth'];
  description: Transaction['description'];
  items: TransactionItemBody[];
  updatedAt: Transaction['updatedAt'];
}

/**
 * Revisão em lote. Com `subcategoryId`, cada despesa/receita ganha um item único com o valor
 * inteiro nessa subcategoria; sem ela, só confirma as que não levam itens (fatura, investimento,
 * estorno).
 */
export interface ReviewBatchBody {
  transactions: { id: Transaction['id']; updatedAt: Transaction['updatedAt'] }[];
  subcategoryId: string | null;
}

export interface ReviewBatchResponse {
  reviewed: number;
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
  /** `pending` = caixa de entrada. */
  reviewStatus?: ReviewStatus;
  /** Texto na descrição. */
  search?: string;
  page?: number;
  limit?: number;
}

export interface ReclassifySubcategoryBody {
  targetSubcategoryId: string;
}

export interface ReclassifySubcategoryResponse {
  /** Quantos itens mudaram de subcategoria. */
  moved: number;
}
