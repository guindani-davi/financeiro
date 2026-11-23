import type { CardSummary } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

export abstract class ICardsController {
  public abstract summary(accountId: string, context: RequestContext): Promise<CardSummary>;
}
