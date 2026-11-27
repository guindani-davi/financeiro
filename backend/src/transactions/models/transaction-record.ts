import type { Transaction } from '@financeiro/shared';

/**
 * Transação completa, como está no banco (com os itens privados), mais o que as policies
 * precisam saber. Nunca sai da API: o service a converte com o `AllowancePrivacyPolicy`.
 */
export interface TransactionRecord {
  readonly transaction: Transaction;
  /** Dono da conta; `null` = conta do casal. */
  readonly accountOwnerId: string | null;
  readonly archivedAt: string | null;
  /**
   * Ids das partes (`<itemId>:<personId>` → id), quando lidos (`findById`). Na edição, a parte da
   * mesma pessoa no mesmo item mantém o id: os reembolsos vinculados continuam valendo.
   */
  readonly shareIds?: ReadonlyMap<string, string>;
}
