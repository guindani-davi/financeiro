import type { HistoryEvent, HistoryKind } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

export abstract class IHistoryController {
  public abstract history(
    kind: HistoryKind,
    id: string,
    context: RequestContext,
  ): Promise<HistoryEvent[]>;
}
