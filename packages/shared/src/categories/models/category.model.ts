import type { CategoryKind } from '../enums/category-kind.enum.js';
import type { Subcategory } from './subcategory.model.js';

/** Primeiro nível da árvore de despesas ou de receitas, com as subcategorias em ordem. */
export class Category {
  public constructor(
    public readonly id: string,
    public readonly kind: CategoryKind,
    public readonly name: string,
    public readonly sortOrder: number,
    /** ISO 8601; `null` = ativa. */
    public readonly archivedAt: string | null,
    /** ISO 8601. Enviado de volta nas edições (optimistic locking). */
    public readonly updatedAt: string,
    public readonly subcategories: readonly Subcategory[],
  ) {}

  public isActive(): boolean {
    return this.archivedAt === null;
  }

  /** Subcategoria ativa = não arquivada e com a categoria ativa. */
  public activeSubcategories(): Subcategory[] {
    return this.isActive()
      ? this.subcategories.filter((subcategory) => subcategory.archivedAt === null)
      : [];
  }
}
