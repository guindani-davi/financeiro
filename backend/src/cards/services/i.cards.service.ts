import type { CardBill, CardSummary } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Fatura de um cartão com o dono, para o aviso de vencimento (UC-38). */
export interface CardBillDue extends CardBill {
  readonly accountId: string;
  readonly accountName: string;
  /** `null` = conta do casal. */
  readonly ownerId: string | null;
  /** Primeiro dia de compras da fatura (o fechamento anterior), `AAAA-MM-DD`. */
  readonly periodStart: string;
  /** Último dia de compras da fatura (a véspera do fechamento), `AAAA-MM-DD`. */
  readonly periodEnd: string;
}

/** Faturas e parcelamentos de um cartão (UC-18). */
export abstract class ICardsService {
  /** Faturas e total comprometido para todos; as compras parceladas só para o dono. */
  public abstract summary(accountId: string, context: RequestContext): Promise<CardSummary>;

  /** Faturas fechadas, com valor em aberto, que vencem entre as datas (todos os cartões). */
  public abstract openBillsDue(fromDate: string, toDate: string): Promise<CardBillDue[]>;
}
