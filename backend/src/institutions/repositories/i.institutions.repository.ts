import type { Institution } from '@financeiro/shared';
import type { InstitutionChanges, NewInstitutionData } from '../mappers/institution.mapper.js';

export abstract class IInstitutionsRepository {
  /** Todas, ativas e arquivadas, por nome. */
  public abstract list(): Promise<Institution[]>;

  public abstract findById(id: Institution['id']): Promise<Institution | null>;

  public abstract create(data: NewInstitutionData, actorId: string): Promise<Institution>;

  /**
   * Aplica as mudanças só se o registro ainda tiver `expectedUpdatedAt`.
   * `null` = não existe ou foi alterado por outra pessoa (o service decide qual).
   */
  public abstract update(
    id: Institution['id'],
    changes: InstitutionChanges,
    expectedUpdatedAt: Institution['updatedAt'],
    actorId: string,
  ): Promise<Institution | null>;
}
