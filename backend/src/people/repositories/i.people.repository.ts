import type { Person } from '@financeiro/shared';
import type { AuditStamp } from '../../common/models/audit-stamp.js';

export interface PersonData {
  readonly name: string;
  readonly document: string | null;
  readonly pixKey: string | null;
  readonly notes: string | null;
}

export abstract class IPeopleRepository {
  /** Todas, inclusive as arquivadas, por nome. */
  public abstract list(): Promise<Person[]>;

  public abstract findByIds(ids: readonly string[]): Promise<Person[]>;

  public abstract create(id: string, data: PersonData, audit: AuditStamp): Promise<void>;

  /** `false` = alguém alterou desde `expectedUpdatedAt`. */
  public abstract update(
    id: string,
    data: PersonData & { readonly archived: boolean },
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean>;
}
