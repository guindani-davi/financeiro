import { Institution } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../common/models/audit-stamp.js';
import type { Tables, TablesInsert, TablesUpdate } from '../../database/types.js';

export interface NewInstitutionData {
  readonly id: string;
  readonly name: string;
}

export interface InstitutionChanges {
  readonly name?: string;
  /** `Date` arquiva; `null` reativa; ausente não mexe. */
  readonly archivedAt?: Date | null;
}

@Injectable()
export class InstitutionMapper {
  public toModel(row: Tables<'institutions'>): Institution {
    return new Institution(row.id, row.name, row.archived_at, row.updated_at);
  }

  public toInsert(data: NewInstitutionData, audit: AuditStamp): TablesInsert<'institutions'> {
    return {
      id: data.id,
      name: data.name,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }

  public toUpdate(changes: InstitutionChanges, audit: AuditStamp): TablesUpdate<'institutions'> {
    return {
      ...(changes.name !== undefined && { name: changes.name }),
      ...(changes.archivedAt !== undefined && {
        archived_at: changes.archivedAt?.toISOString() ?? null,
      }),
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }
}
