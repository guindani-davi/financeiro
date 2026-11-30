import type { Reserve, ReserveLink, ReserveMonth } from '@financeiro/shared';
import type { ReserveData, ReserveLinkData } from '../mappers/reserve.mapper.js';

export abstract class IReservesRepository {
  /** Ativas e arquivadas, por prioridade e nome. */
  public abstract list(): Promise<Reserve[]>;

  public abstract findById(id: string): Promise<Reserve | null>;

  public abstract create(id: string, data: ReserveData, actorId: string): Promise<void>;

  /** `false` = alguém alterou desde `expectedUpdatedAt`. */
  public abstract update(
    id: string,
    data: ReserveData,
    archived: boolean,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<boolean>;

  /** Vínculos de todas as reservas, do mais recente ao mais antigo. */
  public abstract listLinks(): Promise<ReserveLink[]>;

  public abstract findLink(id: string): Promise<ReserveLink | null>;

  public abstract addLink(data: ReserveLinkData, actorId: string): Promise<void>;

  /** Encerra o vínculo em `validTo` (deixa de valer neste dia). */
  public abstract endLink(id: string, validTo: string, actorId: string): Promise<void>;

  /** Remove um vínculo lançado por engano (encerrado no próprio dia em que começa). */
  public abstract deleteLink(id: string): Promise<void>;

  /** Saldo de cada reserva ativa no fim do dia (G31). */
  public abstract balancesAt(date: string): Promise<Map<string, number>>;

  /** Saldo de cada reserva ativa no fim de cada mês, de `from` a `to` (`AAAA-MM-01`). */
  public abstract months(from: string, to: string): Promise<Map<string, ReserveMonth[]>>;
}
