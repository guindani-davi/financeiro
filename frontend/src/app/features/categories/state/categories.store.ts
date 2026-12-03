import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { type Category, CategoryKind, type Subcategory } from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { ICategoriesApi } from '../data/i.categories.api';
import { moveAmongVisible } from './reorder';

/** Estado da tela de categorias: as duas árvores, a aba escolhida e as edições. */
@Injectable()
export class CategoriesStore {
  private readonly api = inject(ICategoriesApi);
  private readonly treeResource = rxResource({ stream: () => this.api.listTree() });
  private readonly selectedKind = signal(CategoryKind.EXPENSE);
  private readonly includeArchived = signal(false);

  public readonly kind = this.selectedKind.asReadonly();
  public readonly showingArchived = this.includeArchived.asReadonly();
  public readonly isLoading = this.treeResource.isLoading;
  public readonly loadError = this.treeResource.error;

  /** Categorias da aba atual (todas, na ordem). */
  private readonly categoriesOfKind = computed(() =>
    (this.treeResource.value() ?? []).filter((category) => category.kind === this.selectedKind()),
  );

  /** O que a tela mostra: as arquivadas só quando pedido. */
  public readonly categories = computed(() =>
    this.categoriesOfKind().filter((category) => this.includeArchived() || category.isActive()),
  );

  public visibleSubcategories(category: Category): Subcategory[] {
    return category.subcategories.filter(
      (subcategory) => this.includeArchived() || subcategory.archivedAt === null,
    );
  }

  public selectKind(kind: CategoryKind): void {
    this.selectedKind.set(kind);
  }

  public showArchived(value: boolean): void {
    this.includeArchived.set(value);
  }

  public async createCategory(name: string): Promise<void> {
    await firstValueFrom(this.api.createCategory({ kind: this.selectedKind(), name }));
    this.treeResource.reload();
  }

  public async renameCategory(category: Category, name: string): Promise<void> {
    await firstValueFrom(
      this.api.updateCategory(category.id, { name, updatedAt: category.updatedAt }),
    );
    this.treeResource.reload();
  }

  public async setCategoryArchived(category: Category, archived: boolean): Promise<void> {
    await firstValueFrom(
      this.api.updateCategory(category.id, { archived, updatedAt: category.updatedAt }),
    );
    this.treeResource.reload();
  }

  public async moveCategory(category: Category, direction: -1 | 1): Promise<void> {
    const order = moveAmongVisible(
      this.categoriesOfKind().map((item) => item.id),
      this.categories().map((item) => item.id),
      category.id,
      direction,
    );
    if (!order) return;
    await firstValueFrom(this.api.reorderCategories({ kind: category.kind, ids: order }));
    this.treeResource.reload();
  }

  public async createSubcategory(category: Category, name: string): Promise<void> {
    await firstValueFrom(
      this.api.createSubcategory(category.id, { name, isPrivate: false, isEssential: false }),
    );
    this.treeResource.reload();
  }

  public async updateSubcategory(
    subcategory: Subcategory,
    changes: { name?: string; isPrivate?: boolean; isEssential?: boolean; archived?: boolean },
  ): Promise<void> {
    await firstValueFrom(
      this.api.updateSubcategory(subcategory.id, {
        ...changes,
        updatedAt: subcategory.updatedAt,
      }),
    );
    this.treeResource.reload();
  }

  public async moveSubcategory(
    category: Category,
    subcategory: Subcategory,
    direction: -1 | 1,
  ): Promise<void> {
    const order = moveAmongVisible(
      category.subcategories.map((item) => item.id),
      this.visibleSubcategories(category).map((item) => item.id),
      subcategory.id,
      direction,
    );
    if (!order) return;
    await firstValueFrom(this.api.reorderSubcategories(category.id, { ids: order }));
    this.treeResource.reload();
  }

  /** Destinos possíveis: ativos, mesmo tipo, mesma marcação de privada, outra subcategoria. */
  public reclassifyTargets(
    category: Category,
    subcategory: Subcategory,
  ): { id: string; categoryName: string; name: string }[] {
    return (this.treeResource.value() ?? [])
      .filter((candidate) => candidate.kind === category.kind)
      .flatMap((candidate) =>
        candidate
          .activeSubcategories()
          .filter(
            (target) => target.id !== subcategory.id && target.isPrivate === subcategory.isPrivate,
          )
          .map((target) => ({ id: target.id, categoryName: candidate.name, name: target.name })),
      );
  }

  /** Devolve quantos itens mudaram de subcategoria. */
  public async reclassify(subcategory: Subcategory, targetId: string): Promise<number> {
    const result = await firstValueFrom(this.api.reclassify(subcategory.id, targetId));
    this.treeResource.reload();
    return result.moved;
  }

  /** Busca de novo tudo o que o store mostra (ao entrar na tela; veja `refreshOnEnter`). */
  public refresh(): void {
    this.treeResource.reload();
  }
}
