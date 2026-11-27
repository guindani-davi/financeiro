import type {
  OpenShare,
  RefundLink,
  RefundLinkBody,
  RefundPurchaseItem,
  RefundSuggestionKind,
} from '@financeiro/shared';
import type { AuditStamp } from '../../common/models/audit-stamp.js';

/** Sugestão como `find_refund_suggestions` devolve. */
export interface RefundSuggestionRef {
  readonly kind: RefundSuggestionKind;
  readonly refundId: string;
  readonly targetKey: string;
  readonly personId: string | null;
  readonly purchaseId: string | null;
}

/** Reembolso ativo com crédito guardado para uma pessoa. */
export interface CreditRefund {
  readonly refundId: string;
  readonly transactionDate: string;
  readonly amountCents: number;
}

export abstract class IRefundsRepository {
  /** Os vínculos de um reembolso, com o rótulo do alvo. */
  public abstract findLinks(refundId: string): Promise<RefundLink[]>;

  /** Troca todos os vínculos. `false` = o reembolso mudou desde `expectedUpdatedAt`. */
  public abstract saveLinks(
    refundId: string,
    links: readonly (RefundLinkBody & { id: string })[],
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean>;

  /** Partes em aberto, das mais antigas para as mais novas; `null` = de todas as pessoas. */
  public abstract openShares(personId: string | null): Promise<OpenShare[]>;

  /** Reembolsos ativos com crédito da pessoa, dos mais antigos para os mais novos. */
  public abstract creditRefunds(personId: string): Promise<CreditRefund[]>;

  /** Itens de compra que o estorno pode abater (visíveis para `viewerId`). */
  public abstract purchaseItems(viewerId: string, refundId: string): Promise<RefundPurchaseItem[]>;

  public abstract suggestions(viewerId: string): Promise<RefundSuggestionRef[]>;

  public abstract dismiss(
    id: string,
    userId: string,
    refundId: string,
    targetKey: string,
    audit: AuditStamp,
  ): Promise<void>;
}
