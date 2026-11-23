import type { Category, CategoryKind, Subcategory } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Tables } from '../../../database/types.js';
import {
  type CategoryChanges,
  CategoryMapper,
  type NewCategoryData,
  type NewSubcategoryData,
  type SubcategoryChanges,
} from '../../mappers/category.mapper.js';
import { ICategoriesRepository } from '../i.categories.repository.js';

const CATEGORY: EntityLabels = {
  definite: 'a categoria',
  indefinite: 'uma categoria com esse nome',
};
const SUBCATEGORY: EntityLabels = {
  definite: 'a subcategoria',
  indefinite: 'uma subcategoria com esse nome nesta categoria',
};

@Injectable()
export class CategoriesRepository extends ICategoriesRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;
  private readonly mapper: CategoryMapper;

  public constructor(database: IDatabaseClient, clock: IClock, mapper: CategoryMapper) {
    super();
    this.database = database;
    this.clock = clock;
    this.mapper = mapper;
  }

  public async listTree(): Promise<Category[]> {
    const [categories, subcategories] = await Promise.all([
      this.database.client.from('categories').select('*').order('sort_order').order('name'),
      this.database.client.from('subcategories').select('*').order('sort_order').order('name'),
    ]);
    if (categories.error) throw toDomainException(categories.error, CATEGORY);
    if (subcategories.error) throw toDomainException(subcategories.error, SUBCATEGORY);
    return categories.data.map((row) => this.withSubcategories(row, subcategories.data));
  }

  public async findCategory(id: Category['id']): Promise<Category | null> {
    const { data, error } = await this.database.client
      .from('categories')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, CATEGORY);
    return data ? this.withSubcategories(data, await this.subcategoriesOf(id)) : null;
  }

  public async findSubcategory(id: Subcategory['id']): Promise<Subcategory | null> {
    const { data, error } = await this.database.client
      .from('subcategories')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, SUBCATEGORY);
    return data ? this.mapper.toSubcategory(data) : null;
  }

  public async nextCategorySortOrder(kind: CategoryKind): Promise<number> {
    const { data, error } = await this.database.client
      .from('categories')
      .select('sort_order')
      .eq('kind', kind)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw toDomainException(error, CATEGORY);
    return (data?.sort_order ?? 0) + 1;
  }

  public async nextSubcategorySortOrder(categoryId: Category['id']): Promise<number> {
    const { data, error } = await this.database.client
      .from('subcategories')
      .select('sort_order')
      .eq('category_id', categoryId)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw toDomainException(error, SUBCATEGORY);
    return (data?.sort_order ?? 0) + 1;
  }

  public async createCategory(data: NewCategoryData, actorId: string): Promise<Category> {
    const row = this.mapper.toCategoryInsert(data, this.stamp(actorId));
    const { data: created, error } = await this.database.client
      .from('categories')
      .insert(row)
      .select('*')
      .single();
    if (error) throw toDomainException(error, CATEGORY);
    return this.mapper.toCategory(created, []);
  }

  public async updateCategory(
    id: Category['id'],
    changes: CategoryChanges,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<Category | null> {
    const { data, error } = await this.database.client
      .from('categories')
      .update(this.mapper.toCategoryUpdate(changes, this.stamp(actorId)))
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('*')
      .maybeSingle();
    if (error) throw toDomainException(error, CATEGORY);
    return data ? this.withSubcategories(data, await this.subcategoriesOf(id)) : null;
  }

  public async createSubcategory(data: NewSubcategoryData, actorId: string): Promise<Subcategory> {
    const row = this.mapper.toSubcategoryInsert(data, this.stamp(actorId));
    const { data: created, error } = await this.database.client
      .from('subcategories')
      .insert(row)
      .select('*')
      .single();
    if (error) throw toDomainException(error, SUBCATEGORY);
    return this.mapper.toSubcategory(created);
  }

  public async updateSubcategory(
    id: Subcategory['id'],
    changes: SubcategoryChanges,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<Subcategory | null> {
    const { data, error } = await this.database.client
      .from('subcategories')
      .update(this.mapper.toSubcategoryUpdate(changes, this.stamp(actorId)))
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('*')
      .maybeSingle();
    if (error) throw toDomainException(error, SUBCATEGORY);
    return data ? this.mapper.toSubcategory(data) : null;
  }

  public async reorderCategories(
    kind: CategoryKind,
    ids: readonly string[],
    actorId: string,
  ): Promise<void> {
    const stamp = this.stamp(actorId);
    // Poucas linhas (dezenas): uma atualização por item é simples e não precisa de função SQL.
    // A ordem não é regra de negócio: uma falha no meio deixa uma ordem válida, só incompleta.
    for (const [index, id] of ids.entries()) {
      const { error } = await this.database.client
        .from('categories')
        .update({ sort_order: index + 1, updated_at: stamp.at, updated_by: stamp.by })
        .eq('id', id)
        .eq('kind', kind);
      if (error) throw toDomainException(error, CATEGORY);
    }
  }

  public async reorderSubcategories(
    categoryId: Category['id'],
    ids: readonly string[],
    actorId: string,
  ): Promise<void> {
    const stamp = this.stamp(actorId);
    for (const [index, id] of ids.entries()) {
      const { error } = await this.database.client
        .from('subcategories')
        .update({ sort_order: index + 1, updated_at: stamp.at, updated_by: stamp.by })
        .eq('id', id)
        .eq('category_id', categoryId);
      if (error) throw toDomainException(error, SUBCATEGORY);
    }
  }

  private async subcategoriesOf(categoryId: string): Promise<Tables<'subcategories'>[]> {
    const { data, error } = await this.database.client
      .from('subcategories')
      .select('*')
      .eq('category_id', categoryId)
      .order('sort_order')
      .order('name');
    if (error) throw toDomainException(error, SUBCATEGORY);
    return data;
  }

  private withSubcategories(
    row: Tables<'categories'>,
    subcategoryRows: readonly Tables<'subcategories'>[],
  ): Category {
    return this.mapper.toCategory(
      row,
      subcategoryRows
        .filter((subcategory) => subcategory.category_id === row.id)
        .map((subcategory) => this.mapper.toSubcategory(subcategory)),
    );
  }

  private stamp(actorId: string) {
    return { at: this.clock.nowIso(), by: actorId };
  }
}
