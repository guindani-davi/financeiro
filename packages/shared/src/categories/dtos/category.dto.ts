import type { Category } from '../models/category.model.js';
import type { Subcategory } from '../models/subcategory.model.js';

export const CATEGORY_NAME_MAX_LENGTH = 40;

export interface CreateCategoryBody {
  kind: Category['kind'];
  name: Category['name'];
}

export interface UpdateCategoryBody {
  name?: Category['name'];
  /** `true` arquiva (e esconde as subcategorias); `false` reativa. */
  archived?: boolean;
  updatedAt: Category['updatedAt'];
}

export interface CreateSubcategoryBody {
  name: Subcategory['name'];
  isPrivate: Subcategory['isPrivate'];
  isEssential: Subcategory['isEssential'];
}

export interface UpdateSubcategoryBody {
  name?: Subcategory['name'];
  isPrivate?: Subcategory['isPrivate'];
  isEssential?: Subcategory['isEssential'];
  archived?: boolean;
  updatedAt: Subcategory['updatedAt'];
}

/** Nova ordem: todos os ids, na ordem desejada. */
export interface ReorderCategoriesBody {
  kind: Category['kind'];
  ids: Category['id'][];
}

export interface ReorderSubcategoriesBody {
  ids: Subcategory['id'][];
}
