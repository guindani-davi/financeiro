import { Category, type CategoryKind, Subcategory } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../common/models/audit-stamp.js';
import type { Tables, TablesInsert, TablesUpdate } from '../../database/types.js';

export interface NewCategoryData {
  readonly id: string;
  readonly kind: CategoryKind;
  readonly name: string;
  readonly sortOrder: number;
}

export interface CategoryChanges {
  readonly name?: string;
  /** `Date` arquiva; `null` reativa; ausente não mexe. */
  readonly archivedAt?: Date | null;
}

export interface NewSubcategoryData {
  readonly id: string;
  readonly categoryId: string;
  readonly name: string;
  readonly isPrivate: boolean;
  readonly isEssential: boolean;
  readonly sortOrder: number;
}

export interface SubcategoryChanges {
  readonly name?: string;
  readonly isPrivate?: boolean;
  readonly isEssential?: boolean;
  readonly archivedAt?: Date | null;
}

function archivedAtColumn(value: Date | null | undefined) {
  return value === undefined ? {} : { archived_at: value?.toISOString() ?? null };
}

@Injectable()
export class CategoryMapper {
  public toSubcategory(row: Tables<'subcategories'>): Subcategory {
    return new Subcategory(
      row.id,
      row.category_id,
      row.name,
      row.is_private,
      row.is_essential,
      row.sort_order,
      row.archived_at,
      row.updated_at,
    );
  }

  public toCategory(row: Tables<'categories'>, subcategories: readonly Subcategory[]): Category {
    return new Category(
      row.id,
      row.kind as CategoryKind,
      row.name,
      row.sort_order,
      row.archived_at,
      row.updated_at,
      subcategories,
    );
  }

  public toCategoryInsert(data: NewCategoryData, audit: AuditStamp): TablesInsert<'categories'> {
    return {
      id: data.id,
      kind: data.kind,
      name: data.name,
      sort_order: data.sortOrder,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }

  public toCategoryUpdate(changes: CategoryChanges, audit: AuditStamp): TablesUpdate<'categories'> {
    return {
      ...(changes.name !== undefined && { name: changes.name }),
      ...archivedAtColumn(changes.archivedAt),
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }

  public toSubcategoryInsert(
    data: NewSubcategoryData,
    audit: AuditStamp,
  ): TablesInsert<'subcategories'> {
    return {
      id: data.id,
      category_id: data.categoryId,
      name: data.name,
      is_private: data.isPrivate,
      is_essential: data.isEssential,
      sort_order: data.sortOrder,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }

  public toSubcategoryUpdate(
    changes: SubcategoryChanges,
    audit: AuditStamp,
  ): TablesUpdate<'subcategories'> {
    return {
      ...(changes.name !== undefined && { name: changes.name }),
      ...(changes.isPrivate !== undefined && { is_private: changes.isPrivate }),
      ...(changes.isEssential !== undefined && { is_essential: changes.isEssential }),
      ...archivedAtColumn(changes.archivedAt),
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }
}
