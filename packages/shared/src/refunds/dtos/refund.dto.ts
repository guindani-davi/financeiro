import type { RefundLinkBody } from '../models/refund.model.js';

export const REFUND_LINKS_MAX = 100;

/** Troca todos os vínculos de um reembolso (vazio = desvincular tudo). */
export interface SaveRefundLinksBody {
  links: RefundLinkBody[];
  /** Versão do reembolso que a pessoa viu. */
  updatedAt: string;
}

export interface RefundSuggestionBody {
  refundId: string;
  targetKey: string;
  /** Versão do reembolso que a pessoa viu (só no aceitar). */
  updatedAt?: string;
}
