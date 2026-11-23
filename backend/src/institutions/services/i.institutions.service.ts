import type { CreateInstitutionBody, Institution, UpdateInstitutionBody } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

export abstract class IInstitutionsService {
  public abstract list(): Promise<Institution[]>;

  /** Lança `EntityNotFoundException`. */
  public abstract getById(id: Institution['id']): Promise<Institution>;

  /** Lança `EntityNotFoundException` ou `InstitutionArchivedException`. */
  public abstract getActiveById(id: Institution['id']): Promise<Institution>;

  public abstract create(
    body: CreateInstitutionBody,
    context: RequestContext,
  ): Promise<Institution>;

  public abstract update(
    id: Institution['id'],
    body: UpdateInstitutionBody,
    context: RequestContext,
  ): Promise<Institution>;
}
