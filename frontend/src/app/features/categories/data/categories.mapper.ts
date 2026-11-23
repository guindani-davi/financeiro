import { Category, Subcategory } from '@financeiro/shared';

/** JSON da API (sem métodos) → modelos do `@financeiro/shared`. */
export const CategoriesMapper = {
  toSubcategory(json: Subcategory): Subcategory {
    return new Subcategory(
      json.id,
      json.categoryId,
      json.name,
      json.isPrivate,
      json.isEssential,
      json.sortOrder,
      json.archivedAt,
      json.updatedAt,
    );
  },

  toCategory(json: Category): Category {
    return new Category(
      json.id,
      json.kind,
      json.name,
      json.sortOrder,
      json.archivedAt,
      json.updatedAt,
      json.subcategories.map(CategoriesMapper.toSubcategory),
    );
  },
};
