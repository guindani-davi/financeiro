import type { CardSummary } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Faturas e parcelamentos de um cartão (UC-18). */
export abstract class ICardsService {
  /** Faturas e total comprometido para todos; as compras parceladas só para o dono. */
  public abstract summary(accountId: string, context: RequestContext): Promise<CardSummary>;
}
