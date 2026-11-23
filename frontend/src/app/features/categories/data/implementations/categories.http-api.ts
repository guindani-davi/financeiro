import { inject, Injectable } from '@angular/core';
import type {
  Category,
  CreateCategoryBody,
  CreateSubcategoryBody,
  ReclassifySubcategoryResponse,
  ReorderCategoriesBody,
  ReorderSubcategoriesBody,
  Subcategory,
  UpdateCategoryBody,
  UpdateSubcategoryBody,
} from '@financeiro/shared';
import { map, type Observable } from 'rxjs';
import { ApiClient } from '../../../../core/http/api-client';
import { CategoriesMapper } from '../categories.mapper';
import { ICategoriesApi } from '../i.categories.api';

@Injectable()
export class CategoriesHttpApi extends ICategoriesApi {
  private readonly api = inject(ApiClient);

  public listTree(): Observable<Category[]> {
    return this.api
      .get<Category[]>('/categories')
      .pipe(map((categories) => categories.map(CategoriesMapper.toCategory)));
  }

  public createCategory(body: CreateCategoryBody): Observable<Category> {
    return this.api.post<Category>('/categories', body).pipe(map(CategoriesMapper.toCategory));
  }

  public updateCategory(id: Category['id'], body: UpdateCategoryBody): Observable<Category> {
    return this.api
      .patch<Category>(`/categories/${id}`, body)
      .pipe(map(CategoriesMapper.toCategory));
  }

  public reorderCategories(body: ReorderCategoriesBody): Observable<Category[]> {
    return this.api
      .put<Category[]>('/categories/order', body)
      .pipe(map((categories) => categories.map(CategoriesMapper.toCategory)));
  }

  public createSubcategory(
    categoryId: Category['id'],
    body: CreateSubcategoryBody,
  ): Observable<Subcategory> {
    return this.api
      .post<Subcategory>(`/categories/${categoryId}/subcategories`, body)
      .pipe(map(CategoriesMapper.toSubcategory));
  }

  public updateSubcategory(
    id: Subcategory['id'],
    body: UpdateSubcategoryBody,
  ): Observable<Subcategory> {
    return this.api
      .patch<Subcategory>(`/subcategories/${id}`, body)
      .pipe(map(CategoriesMapper.toSubcategory));
  }

  public reclassify(
    fromId: Subcategory['id'],
    targetSubcategoryId: Subcategory['id'],
  ): Observable<ReclassifySubcategoryResponse> {
    return this.api.post<ReclassifySubcategoryResponse>(`/subcategories/${fromId}/reclassify`, {
      targetSubcategoryId,
    });
  }

  public reorderSubcategories(
    categoryId: Category['id'],
    body: ReorderSubcategoriesBody,
  ): Observable<Category> {
    return this.api
      .put<Category>(`/categories/${categoryId}/subcategories/order`, body)
      .pipe(map(CategoriesMapper.toCategory));
  }
}
