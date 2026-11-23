import type { Routes } from '@angular/router';
import { ICategoriesApi } from './data/i.categories.api';
import { CategoriesHttpApi } from './data/implementations/categories.http-api';
import { CategoriesStore } from './state/categories.store';

export const CATEGORIES_ROUTES: Routes = [
  {
    path: '',
    title: 'Categorias · Financeiro',
    providers: [{ provide: ICategoriesApi, useClass: CategoriesHttpApi }, CategoriesStore],
    loadComponent: () =>
      import('./pages/category-settings/category-settings').then((m) => m.CategorySettings),
  },
];
