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
import type { Observable } from 'rxjs';

/** Rotas /api/categories e /api/subcategories. */
export abstract class ICategoriesApi {
  public abstract listTree(): Observable<Category[]>;

  public abstract createCategory(body: CreateCategoryBody): Observable<Category>;

  public abstract updateCategory(
    id: Category['id'],
    body: UpdateCategoryBody,
  ): Observable<Category>;

  public abstract reorderCategories(body: ReorderCategoriesBody): Observable<Category[]>;

  public abstract createSubcategory(
    categoryId: Category['id'],
    body: CreateSubcategoryBody,
  ): Observable<Subcategory>;

  public abstract updateSubcategory(
    id: Subcategory['id'],
    body: UpdateSubcategoryBody,
  ): Observable<Subcategory>;

  public abstract reorderSubcategories(
    categoryId: Category['id'],
    body: ReorderSubcategoriesBody,
  ): Observable<Category>;
}
