import type { Person } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { CreatePersonBodyDTO, UpdatePersonBodyDTO } from '../dtos/person.dtos.js';

export abstract class IPeopleController {
  public abstract list(): Promise<Person[]>;

  public abstract create(body: CreatePersonBodyDTO, context: RequestContext): Promise<Person>;

  public abstract update(
    id: string,
    body: UpdatePersonBodyDTO,
    context: RequestContext,
  ): Promise<Person>;
}
