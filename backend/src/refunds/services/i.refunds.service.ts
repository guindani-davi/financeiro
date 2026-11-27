import type {
  OpenShare,
  RefundDetail,
  RefundPurchaseItem,
  RefundSuggestion,
  RefundSuggestionBody,
  SaveRefundLinksBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Reembolsos (UC-42, UC-46): para onde vai cada parte do valor e as sugestões. */
export abstract class IRefundsService {
  public abstract get(id: string, context: RequestContext): Promise<RefundDetail>;

  public abstract saveLinks(
    id: string,
    body: SaveRefundLinksBody,
    context: RequestContext,
  ): Promise<RefundDetail>;

  public abstract openShares(personId: string): Promise<OpenShare[]>;

  public abstract purchaseItems(id: string, context: RequestContext): Promise<RefundPurchaseItem[]>;

  public abstract suggestions(context: RequestContext): Promise<RefundSuggestion[]>;

  public abstract acceptSuggestion(
    body: RefundSuggestionBody,
    context: RequestContext,
  ): Promise<RefundDetail>;

  public abstract dismissSuggestion(
    body: RefundSuggestionBody,
    context: RequestContext,
  ): Promise<void>;
}
