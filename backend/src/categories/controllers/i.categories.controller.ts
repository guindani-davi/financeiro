import type { Category, ReclassifySubcategoryResponse, Subcategory } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  CreateCategoryBodyDTO,
  CreateSubcategoryBodyDTO,
  ReclassifySubcategoryBodyDTO,
  ReorderCategoriesBodyDTO,
  ReorderSubcategoriesBodyDTO,
  UpdateCategoryBodyDTO,
  UpdateSubcategoryBodyDTO,
} from '../dtos/category.dtos.js';

export abstract class ICategoriesController {
  public abstract listTree(): Promise<Category[]>;

  public abstract createCategory(
    body: CreateCategoryBodyDTO,
    context: RequestContext,
  ): Promise<Category>;

  public abstract updateCategory(
    id: string,
    body: UpdateCategoryBodyDTO,
    context: RequestContext,
  ): Promise<Category>;

  public abstract reorderCategories(
    body: ReorderCategoriesBodyDTO,
    context: RequestContext,
  ): Promise<Category[]>;

  public abstract createSubcategory(
    categoryId: string,
    body: CreateSubcategoryBodyDTO,
    context: RequestContext,
  ): Promise<Subcategory>;

  public abstract reorderSubcategories(
    categoryId: string,
    body: ReorderSubcategoriesBodyDTO,
    context: RequestContext,
  ): Promise<Category>;
}

export abstract class ISubcategoriesController {
  public abstract reclassify(
    id: string,
    body: ReclassifySubcategoryBodyDTO,
    context: RequestContext,
  ): Promise<ReclassifySubcategoryResponse>;

  public abstract update(
    id: string,
    body: UpdateSubcategoryBodyDTO,
    context: RequestContext,
  ): Promise<Subcategory>;
}
