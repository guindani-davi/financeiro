import { describe, expect, it } from 'vitest';
import { CategoryKind } from '../enums/category-kind.enum.js';
import { Category } from './category.model.js';
import { Subcategory } from './subcategory.model.js';

const AT = '2026-11-23T12:00:00.000Z';

function sub(id: string, archivedAt: string | null = null): Subcategory {
  return new Subcategory(id, 'cat', id, false, false, 1, archivedAt, AT);
}

describe('Category', () => {
  it('subcategorias ativas: as não arquivadas de uma categoria ativa', () => {
    const category = new Category('cat', CategoryKind.EXPENSE, 'Saúde', 1, null, AT, [
      sub('médico'),
      sub('antiga', AT),
    ]);
    expect(category.activeSubcategories().map((item) => item.id)).toEqual(['médico']);
  });

  it('categoria arquivada não tem subcategorias ativas', () => {
    const category = new Category('cat', CategoryKind.EXPENSE, 'Saúde', 1, AT, AT, [sub('médico')]);
    expect(category.isActive()).toBe(false);
    expect(category.activeSubcategories()).toEqual([]);
  });
});
