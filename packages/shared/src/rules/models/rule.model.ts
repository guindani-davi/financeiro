import type { ReviewTransactionType } from '../../transactions/enums/transaction-type.enum.js';

export const RULE_NAME_MAX_LENGTH = 80;
export const RULE_TEXT_MAX_LENGTH = 100;

/** Entrada (valor positivo no app) ou saída (negativo). */
export enum RuleDirection {
  IN = 'in',
  OUT = 'out',
}

/** Todas as condições preenchidas precisam casar; ao menos uma é obrigatória. */
export interface RuleConditions {
  accountId: string | null;
  /** Texto contido na descrição do banco (sem diferença de maiúsculas e acentos). */
  descriptionContains: string | null;
  /** Categoria do Pluggy, igual (ex.: "Groceries"). */
  providerCategory: string | null;
  /** Documento da outra ponta do Pix/TED, como o banco manda. */
  counterpartyDocument: string | null;
  direction: RuleDirection | null;
  /** Faixa de valor, sem sinal, em centavos. */
  minAmountCents: number | null;
  maxAmountCents: number | null;
}

/** Ao menos tipo, subcategoria ou compromisso. A subcategoria vira o item único da transação. */
export interface RuleActions {
  type: ReviewTransactionType | null;
  subcategoryId: string | null;
  /** Já sai da caixa de entrada (só quando a transação fica completa). */
  markReviewed: boolean;
  /**
   * Liga a transação nova à conta da casa prevista no mês (UC-32). Sem tipo e subcategoria,
   * usa os do compromisso.
   */
  commitmentId: string | null;
}

/**
 * Regra automática da importação (UC-24). Do casal, exceto a que leva a uma subcategoria
 * privada: essa só aparece e vale para quem a criou.
 */
export interface Rule {
  id: string;
  ownerId: string;
  name: string;
  /** Menor primeiro; a primeira que casa decide. */
  priority: number;
  isActive: boolean;
  conditions: RuleConditions;
  actions: RuleActions;
  /** Leva a uma subcategoria privada (só o dono vê). */
  isPrivate: boolean;
  updatedAt: string;
}
