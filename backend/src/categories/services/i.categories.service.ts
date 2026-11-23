import type {
  Category,
  CreateCategoryBody,
  CreateSubcategoryBody,
  ReorderCategoriesBody,
  ReclassifySubcategoryBody,
  ReclassifySubcategoryResponse,
  ReorderSubcategoriesBody,
  Subcategory,
  UpdateCategoryBody,
  UpdateSubcategoryBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { SubcategoryInfo } from '../repositories/i.categories.repository.js';

export type { SubcategoryInfo };

export abstract class ICategoriesService {
  /** Para validar itens de transação. Ids inexistentes ficam de fora do resultado. */
  public abstract findSubcategoryInfo(ids: readonly string[]): Promise<SubcategoryInfo[]>;

  /**
   * Move os itens de uma subcategoria para outra (mesmo tipo e mesma marcação de privada).
   * Numa subcategoria privada, move só os itens das contas de quem pede.
   */
  public abstract reclassify(
    fromId: Subcategory['id'],
    body: ReclassifySubcategoryBody,
    context: RequestContext,
  ): Promise<ReclassifySubcategoryResponse>;

  public abstract listTree(): Promise<Category[]>;

  public abstract createCategory(
    body: CreateCategoryBody,
    context: RequestContext,
  ): Promise<Category>;

  public abstract updateCategory(
    id: Category['id'],
    body: UpdateCategoryBody,
    context: RequestContext,
  ): Promise<Category>;

  public abstract reorderCategories(
    body: ReorderCategoriesBody,
    context: RequestContext,
  ): Promise<Category[]>;

  public abstract createSubcategory(
    categoryId: Category['id'],
    body: CreateSubcategoryBody,
    context: RequestContext,
  ): Promise<Subcategory>;

  public abstract updateSubcategory(
    id: Subcategory['id'],
    body: UpdateSubcategoryBody,
    context: RequestContext,
  ): Promise<Subcategory>;

  public abstract reorderSubcategories(
    categoryId: Category['id'],
    body: ReorderSubcategoriesBody,
    context: RequestContext,
  ): Promise<Category>;
}
