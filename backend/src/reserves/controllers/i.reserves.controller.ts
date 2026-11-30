import type { ReserveSummary } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  AddReserveLinkBodyDTO,
  CreateReserveBodyDTO,
  EndReserveLinkBodyDTO,
  UpdateReserveBodyDTO,
} from '../dtos/reserve.dtos.js';

export abstract class IReservesController {
  public abstract list(): Promise<ReserveSummary[]>;

  public abstract create(
    body: CreateReserveBodyDTO,
    context: RequestContext,
  ): Promise<ReserveSummary>;

  public abstract update(
    id: string,
    body: UpdateReserveBodyDTO,
    context: RequestContext,
  ): Promise<ReserveSummary>;

  public abstract addLink(
    id: string,
    body: AddReserveLinkBodyDTO,
    context: RequestContext,
  ): Promise<ReserveSummary>;

  public abstract endLink(
    id: string,
    linkId: string,
    body: EndReserveLinkBodyDTO,
    context: RequestContext,
  ): Promise<ReserveSummary>;
}
