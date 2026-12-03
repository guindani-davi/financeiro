import { Component, inject, signal } from '@angular/core';
import {
  type Category,
  CategoryKind,
  DomainExceptionCode,
  type Subcategory,
} from '@financeiro/shared';
import { LucideArrowDown, LucideArrowUp } from '@lucide/angular';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { SettingsNav } from '../../../../layout/settings-nav/settings-nav';
import { CategoriesStore } from '../../state/categories.store';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';
import { groupByCategory } from '../../../../ui/category-groups/category-groups';

type Editing = { readonly kind: 'category' | 'subcategory'; readonly id: string } | null;

/** Configurações › Categorias: as duas árvores, com criação, edição, ordem e arquivamento. */
@Component({
  selector: 'app-category-settings',
  imports: [LucideArrowDown, LucideArrowUp, SettingsNav],
  templateUrl: './category-settings.html',
})
export class CategorySettings {
  private readonly confirm = inject(ConfirmService);
  protected readonly store = inject(CategoriesStore);
  protected readonly kinds = [
    { value: CategoryKind.EXPENSE, label: 'Despesas' },
    { value: CategoryKind.INCOME, label: 'Receitas' },
  ];

  protected readonly newCategoryName = signal('');
  protected readonly newSubcategoryNames = signal<Record<string, string>>({});
  protected readonly editing = signal<Editing>(null);
  protected readonly editName = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly groupByCategory = groupByCategory;
  protected readonly notice = signal<string | null>(null);
  protected readonly reclassifyingId = signal<string | null>(null);
  protected readonly reclassifyTarget = signal('');

  protected isEditing(kind: 'category' | 'subcategory', id: string): boolean {
    const editing = this.editing();
    return editing?.kind === kind && editing.id === id;
  }

  protected startEdit(kind: 'category' | 'subcategory', id: string, name: string): void {
    this.editName.set(name);
    this.editing.set({ kind, id });
  }

  protected newSubcategoryName(categoryId: string): string {
    return this.newSubcategoryNames()[categoryId] ?? '';
  }

  protected setNewSubcategoryName(categoryId: string, name: string): void {
    this.newSubcategoryNames.update((names) => ({ ...names, [categoryId]: name }));
  }

  protected toggleArchived(event: Event): void {
    this.store.showArchived((event.target as HTMLInputElement).checked);
  }

  protected addCategory(): Promise<void> {
    const name = this.newCategoryName().trim();
    if (!name) return Promise.resolve();
    return this.run(async () => {
      await this.store.createCategory(name);
      this.newCategoryName.set('');
    });
  }

  protected addSubcategory(category: Category): Promise<void> {
    const name = this.newSubcategoryName(category.id).trim();
    if (!name) return Promise.resolve();
    return this.run(async () => {
      await this.store.createSubcategory(category, name);
      this.setNewSubcategoryName(category.id, '');
    });
  }

  protected renameCategory(category: Category): Promise<void> {
    const name = this.editName().trim();
    if (!name) return Promise.resolve();
    return this.run(async () => {
      await this.store.renameCategory(category, name);
      this.editing.set(null);
    });
  }

  protected renameSubcategory(subcategory: Subcategory): Promise<void> {
    const name = this.editName().trim();
    if (!name) return Promise.resolve();
    return this.run(async () => {
      await this.store.updateSubcategory(subcategory, { name });
      this.editing.set(null);
    });
  }

  protected setCategoryArchived(category: Category, archived: boolean): Promise<void> {
    return this.run(() => this.store.setCategoryArchived(category, archived));
  }

  protected setSubcategoryArchived(subcategory: Subcategory, archived: boolean): Promise<void> {
    return this.run(() => this.store.updateSubcategory(subcategory, { archived }));
  }

  protected setEssential(subcategory: Subcategory, isEssential: boolean): Promise<void> {
    return this.run(() => this.store.updateSubcategory(subcategory, { isEssential }));
  }

  /** Mudar a privacidade vale para os lançamentos antigos: pede confirmação antes. */
  protected async setPrivate(
    subcategory: Subcategory,
    isPrivate: boolean,
    input: HTMLInputElement,
  ): Promise<void> {
    const message = isPrivate
      ? `Tornar "${subcategory.name}" privada? Os lançamentos dela, inclusive os antigos, deixam de aparecer para o outro usuário (ele verá só o total do mês).`
      : `Tornar "${subcategory.name}" visível? Os lançamentos dela, inclusive os antigos, passam a aparecer para o outro usuário.`;
    if (!(await this.confirm.ask(message, isPrivate ? 'Tornar privada' : 'Tornar visível'))) {
      input.checked = !isPrivate;
      return Promise.resolve();
    }
    return this.run(() => this.store.updateSubcategory(subcategory, { isPrivate }));
  }

  protected startReclassify(subcategory: Subcategory): void {
    this.reclassifyTarget.set('');
    this.reclassifyingId.set(subcategory.id);
  }

  protected async reclassify(subcategory: Subcategory): Promise<void> {
    const targetId = this.reclassifyTarget();
    if (!targetId) return Promise.resolve();
    const scope = subcategory.isPrivate ? ' das suas contas' : '';
    if (
      !(await this.confirm.ask(
        `Mover todos os lançamentos${scope} de "${subcategory.name}" para a subcategoria escolhida? Os lançamentos antigos passam a aparecer na nova.`,
        'Mover',
      ))
    ) {
      return Promise.resolve();
    }
    return this.run(async () => {
      const moved = await this.store.reclassify(subcategory, targetId);
      this.reclassifyingId.set(null);
      this.notice.set(moved === 1 ? '1 item foi movido.' : `${moved} itens foram movidos.`);
    });
  }

  protected moveCategory(category: Category, direction: -1 | 1): Promise<void> {
    return this.run(() => this.store.moveCategory(category, direction));
  }

  protected moveSubcategory(
    category: Category,
    subcategory: Subcategory,
    direction: -1 | 1,
  ): Promise<void> {
    return this.run(() => this.store.moveSubcategory(category, subcategory, direction));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        this.store.refresh();
      }
    } finally {
      this.busy.set(false);
    }
  }
}
