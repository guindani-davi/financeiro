import type {
  OpenShare,
  RefundDetail,
  RefundPurchaseItem,
  RefundSuggestion,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  OpenSharesQueryDTO,
  RefundSuggestionBodyDTO,
  SaveRefundLinksBodyDTO,
} from '../dtos/refund.dtos.js';

export abstract class IRefundsController {
  public abstract suggestions(context: RequestContext): Promise<RefundSuggestion[]>;

  public abstract accept(
    body: RefundSuggestionBodyDTO,
    context: RequestContext,
  ): Promise<RefundDetail>;

  public abstract dismiss(body: RefundSuggestionBodyDTO, context: RequestContext): Promise<void>;

  public abstract openShares(query: OpenSharesQueryDTO): Promise<OpenShare[]>;

  public abstract get(id: string, context: RequestContext): Promise<RefundDetail>;

  public abstract purchaseItems(id: string, context: RequestContext): Promise<RefundPurchaseItem[]>;

  public abstract saveLinks(
    id: string,
    body: SaveRefundLinksBodyDTO,
    context: RequestContext,
  ): Promise<RefundDetail>;
}
