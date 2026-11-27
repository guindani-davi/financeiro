import type { Transaction } from '../../transactions/models/transaction.model.js';

/** Para onde vai uma parte de um reembolso (UC-42, G25). */
export enum RefundLinkKind {
  /** Parte de uma pessoa num item dividido. */
  SHARE = 'share',
  /** Estorno sem pessoa: abate o item da compra no mês do item (G26). */
  ITEM = 'item',
  /** Excedente que fica como crédito da pessoa. */
  CREDIT = 'credit',
  /** Excedente que vira receita no mês do reembolso. */
  INCOME = 'income',
}

/** Um vínculo como é gravado: só o alvo do tipo vem preenchido. */
export interface RefundLinkBody {
  kind: RefundLinkKind;
  amountCents: number;
  splitShareId: string | null;
  transactionItemId: string | null;
  personId: string | null;
  incomeSubcategoryId: string | null;
}

/** Vínculo gravado, com o que a tela mostra do alvo. */
export interface RefundLink extends RefundLinkBody {
  id: string;
  /** "Remédios · Farmácia (10/03/2031)", "Crédito de Pai", "Outras receitas › Outros". */
  label: string;
}

/** Parte de uma pessoa ainda não toda recebida (as mais antigas primeiro). */
export interface OpenShare {
  splitShareId: string;
  personId: string;
  transactionId: string;
  transactionItemId: string;
  /** Subcategoria do item (padrão da baixa). */
  subcategoryId: string;
  /** `AAAA-MM-DD`. */
  transactionDate: string;
  description: string;
  subcategoryName: string;
  expectedAmountCents: number;
  /** Já recebido por outros reembolsos. */
  receivedAmountCents: number;
  /** Já baixado (UC-43). */
  writtenOffAmountCents: number;
}

/** Item de compra que um estorno sem pessoa pode abater. */
export interface RefundPurchaseItem {
  transactionId: string;
  transactionItemId: string;
  transactionDate: string;
  description: string;
  subcategoryName: string;
  /** Valor da compra inteira (positivo). */
  transactionAmountCents: number;
  /** Parte do casal no item (o item menos as partes de pessoas). */
  coupleAmountCents: number;
  /** Já estornado por outros reembolsos. */
  refundedAmountCents: number;
}

export interface RefundDetail {
  transaction: Transaction;
  links: RefundLink[];
  /** A pessoa pode alterar os vínculos (dona da conta do reembolso ou conta do casal). */
  canEdit: boolean;
}

export enum RefundSuggestionKind {
  /** Entrada de quem tem o documento cadastrado numa pessoa → as partes em aberto dela. */
  PERSON = 'person',
  /** Estorno no cartão → a compra do mesmo cartão e valor. */
  PURCHASE = 'purchase',
}

export interface RefundSuggestion {
  kind: RefundSuggestionKind;
  refund: Transaction;
  targetKey: string;
  /** "Pai" ou a descrição da compra. */
  targetLabel: string;
  /** O que aceitar grava (somado aos vínculos que o reembolso já tem). */
  links: RefundLinkBody[];
}
