import type {
  Category,
  CreateCategoryBody,
  CreateSubcategoryBody,
  ReorderCategoriesBody,
  ReorderSubcategoriesBody,
  Subcategory,
  UpdateCategoryBody,
  UpdateSubcategoryBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

export abstract class ICategoriesService {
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
