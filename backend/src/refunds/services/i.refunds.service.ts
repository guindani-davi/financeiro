import type {
  OpenShare,
  RefundDetail,
  RefundPurchaseItem,
  SaveRefundLinksBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Reembolsos (UC-42, UC-46): para onde vai cada parte do valor. */
export abstract class IRefundsService {
  public abstract get(id: string, context: RequestContext): Promise<RefundDetail>;

  public abstract saveLinks(
    id: string,
    body: SaveRefundLinksBody,
    context: RequestContext,
  ): Promise<RefundDetail>;

  public abstract openShares(personId: string): Promise<OpenShare[]>;

  public abstract purchaseItems(id: string, context: RequestContext): Promise<RefundPurchaseItem[]>;

  /**
   * Usa o crédito da pessoa para quitar as partes em aberto dela, das mais antigas para as mais
   * novas (UC-44): move o valor do vínculo `credit` para vínculos `share` do mesmo reembolso.
   * Reembolsos que quem pede não pode alterar (G1) ficam como estão. Devolve o total aplicado.
   */
  public abstract applyCredit(personId: string, context: RequestContext): Promise<number>;
}
