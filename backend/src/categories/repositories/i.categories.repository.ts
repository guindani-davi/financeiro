import type { Category, CategoryKind, Subcategory } from '@financeiro/shared';
import type {
  CategoryChanges,
  NewCategoryData,
  NewSubcategoryData,
  SubcategoryChanges,
} from '../mappers/category.mapper.js';

/** Subcategoria com o que as transações precisam saber dela. */
export interface SubcategoryInfo {
  readonly subcategory: Subcategory;
  readonly kind: CategoryKind;
  /** Não arquivada e com a categoria ativa. */
  readonly isActive: boolean;
}

export abstract class ICategoriesRepository {
  public abstract findSubcategoryInfo(ids: readonly string[]): Promise<SubcategoryInfo[]>;

  /** Move os itens; com `ownerId`, só os das contas desse dono. Devolve quantos moveu. */
  public abstract reclassifyItems(
    fromId: string,
    toId: string,
    ownerId: string | null,
    actorId: string,
  ): Promise<number>;

  /** As duas árvores inteiras (inclusive arquivadas), em ordem. */
  public abstract listTree(): Promise<Category[]>;

  /** Categoria com as subcategorias. */
  public abstract findCategory(id: Category['id']): Promise<Category | null>;

  public abstract findSubcategory(id: Subcategory['id']): Promise<Subcategory | null>;

  /** Próximo `sort_order` livre (fica por último). */
  public abstract nextCategorySortOrder(kind: CategoryKind): Promise<number>;

  public abstract nextSubcategorySortOrder(categoryId: Category['id']): Promise<number>;

  public abstract createCategory(data: NewCategoryData, actorId: string): Promise<Category>;

  /** `null` = não existe ou foi alterada por outra pessoa. */
  public abstract updateCategory(
    id: Category['id'],
    changes: CategoryChanges,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<Category | null>;

  public abstract createSubcategory(
    data: NewSubcategoryData,
    actorId: string,
  ): Promise<Subcategory>;

  /** `null` = não existe ou foi alterada por outra pessoa. */
  public abstract updateSubcategory(
    id: Subcategory['id'],
    changes: SubcategoryChanges,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<Subcategory | null>;

  /** `sort_order` = posição na lista. Ids de outro tipo são ignorados. */
  public abstract reorderCategories(
    kind: CategoryKind,
    ids: readonly string[],
    actorId: string,
  ): Promise<void>;

  /** `sort_order` = posição na lista. Ids de outra categoria são ignorados. */
  public abstract reorderSubcategories(
    categoryId: Category['id'],
    ids: readonly string[],
    actorId: string,
  ): Promise<void>;
}
