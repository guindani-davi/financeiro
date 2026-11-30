import type { OpenShare, RefundDetail, RefundPurchaseItem } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { OpenSharesQueryDTO, SaveRefundLinksBodyDTO } from '../dtos/refund.dtos.js';

export abstract class IRefundsController {
  public abstract openShares(query: OpenSharesQueryDTO): Promise<OpenShare[]>;

  public abstract get(id: string, context: RequestContext): Promise<RefundDetail>;

  public abstract purchaseItems(id: string, context: RequestContext): Promise<RefundPurchaseItem[]>;

  public abstract saveLinks(
    id: string,
    body: SaveRefundLinksBodyDTO,
    context: RequestContext,
  ): Promise<RefundDetail>;
}
