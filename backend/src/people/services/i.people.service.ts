import type { CreatePersonBody, Person, UpdatePersonBody } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Pessoas com quem o casal divide gastos (UC-40). Do casal: os dois veem e alteram (G21). */
export abstract class IPeopleService {
  public abstract list(): Promise<Person[]>;

  public abstract create(body: CreatePersonBody, context: RequestContext): Promise<Person>;

  public abstract update(
    id: string,
    body: UpdatePersonBody,
    context: RequestContext,
  ): Promise<Person>;

  /** As pessoas pedidas que existem (inclusive arquivadas: o serviço que usa decide). */
  public abstract findByIds(ids: readonly string[]): Promise<Person[]>;
}
