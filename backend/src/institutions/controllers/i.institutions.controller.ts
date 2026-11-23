import type { Institution } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  CreateInstitutionBodyDTO,
  UpdateInstitutionBodyDTO,
} from '../dtos/institution.dtos.js';

export abstract class IInstitutionsController {
  public abstract list(): Promise<Institution[]>;

  public abstract create(
    body: CreateInstitutionBodyDTO,
    context: RequestContext,
  ): Promise<Institution>;

  public abstract update(
    id: string,
    body: UpdateInstitutionBodyDTO,
    context: RequestContext,
  ): Promise<Institution>;
}
