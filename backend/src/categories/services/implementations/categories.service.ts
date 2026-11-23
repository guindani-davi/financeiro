import type {
  Category,
  CreateCategoryBody,
  CreateSubcategoryBody,
  ReorderCategoriesBody,
  ReclassifySubcategoryBody,
  ReclassifySubcategoryResponse,
  ReorderSubcategoriesBody,
  Subcategory,
  UpdateCategoryBody,
  UpdateSubcategoryBody,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { CategoryArchivedException } from '../../exceptions/category-archived/category-archived.exception.js';
import { ReclassifyInvalidException } from '../../exceptions/reclassify-invalid/reclassify-invalid.exception.js';
import {
  ICategoriesRepository,
  type SubcategoryInfo,
} from '../../repositories/i.categories.repository.js';
import { ICategoriesService } from '../i.categories.service.js';

@Injectable()
export class CategoriesService extends ICategoriesService {
  private readonly repository: ICategoriesRepository;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(repository: ICategoriesRepository, idGenerator: IIdGenerator, clock: IClock) {
    super();
    this.repository = repository;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public findSubcategoryInfo(ids: readonly string[]): Promise<SubcategoryInfo[]> {
    return this.repository.findSubcategoryInfo(ids);
  }

  public async reclassify(
    fromId: Subcategory['id'],
    body: ReclassifySubcategoryBody,
    context: RequestContext,
  ): Promise<ReclassifySubcategoryResponse> {
    const infos = await this.repository.findSubcategoryInfo([fromId, body.targetSubcategoryId]);
    const from = infos.find((info) => info.subcategory.id === fromId);
    const to = infos.find((info) => info.subcategory.id === body.targetSubcategoryId);
    if (!from || !to) {
      throw new EntityNotFoundException('a subcategoria');
    }
    if (
      from.subcategory.id === to.subcategory.id ||
      !to.isActive ||
      from.kind !== to.kind ||
      from.subcategory.isPrivate !== to.subcategory.isPrivate
    ) {
      throw new ReclassifyInvalidException();
    }
    const moved = await this.repository.reclassifyItems(
      from.subcategory.id,
      to.subcategory.id,
      from.subcategory.isPrivate ? context.userId : null,
      context.userId,
    );
    return { moved };
  }

  public listTree(): Promise<Category[]> {
    return this.repository.listTree();
  }

  public async createCategory(
    body: CreateCategoryBody,
    context: RequestContext,
  ): Promise<Category> {
    return this.repository.createCategory(
      {
        id: this.idGenerator.generate(),
        kind: body.kind,
        name: body.name.trim(),
        sortOrder: await this.repository.nextCategorySortOrder(body.kind),
      },
      context.userId,
    );
  }

  public async updateCategory(
    id: Category['id'],
    body: UpdateCategoryBody,
    context: RequestContext,
  ): Promise<Category> {
    // Arquivar a categoria não mexe nas subcategorias: elas deixam de valer por estarem numa
    // categoria arquivada (Category.activeSubcategories) e voltam junto ao reativar.
    const updated = await this.repository.updateCategory(
      id,
      {
        ...(body.name !== undefined && { name: body.name.trim() }),
        ...(body.archived !== undefined && { archivedAt: body.archived ? this.clock.now() : null }),
      },
      body.updatedAt,
      context.userId,
    );
    if (updated) {
      return updated;
    }
    await this.getCategory(id);
    throw new ConcurrentModificationException();
  }

  public async reorderCategories(
    body: ReorderCategoriesBody,
    context: RequestContext,
  ): Promise<Category[]> {
    await this.repository.reorderCategories(body.kind, body.ids, context.userId);
    return this.repository.listTree();
  }

  public async createSubcategory(
    categoryId: Category['id'],
    body: CreateSubcategoryBody,
    context: RequestContext,
  ): Promise<Subcategory> {
    const category = await this.getCategory(categoryId);
    if (!category.isActive()) {
      throw new CategoryArchivedException();
    }
    return this.repository.createSubcategory(
      {
        id: this.idGenerator.generate(),
        categoryId,
        name: body.name.trim(),
        isPrivate: body.isPrivate,
        isEssential: body.isEssential,
        sortOrder: await this.repository.nextSubcategorySortOrder(categoryId),
      },
      context.userId,
    );
  }

  public async updateSubcategory(
    id: Subcategory['id'],
    body: UpdateSubcategoryBody,
    context: RequestContext,
  ): Promise<Subcategory> {
    const current = await this.repository.findSubcategory(id);
    if (!current) {
      throw new EntityNotFoundException('a subcategoria');
    }
    const category = await this.getCategory(current.categoryId);
    if (!category.isActive()) {
      throw new CategoryArchivedException();
    }

    const updated = await this.repository.updateSubcategory(
      id,
      {
        ...(body.name !== undefined && { name: body.name.trim() }),
        ...(body.isPrivate !== undefined && { isPrivate: body.isPrivate }),
        ...(body.isEssential !== undefined && { isEssential: body.isEssential }),
        ...(body.archived !== undefined && { archivedAt: body.archived ? this.clock.now() : null }),
      },
      body.updatedAt,
      context.userId,
    );
    if (!updated) {
      throw new ConcurrentModificationException();
    }
    return updated;
  }

  public async reorderSubcategories(
    categoryId: Category['id'],
    body: ReorderSubcategoriesBody,
    context: RequestContext,
  ): Promise<Category> {
    await this.getCategory(categoryId);
    await this.repository.reorderSubcategories(categoryId, body.ids, context.userId);
    return this.getCategory(categoryId);
  }

  private async getCategory(id: Category['id']): Promise<Category> {
    const category = await this.repository.findCategory(id);
    if (!category) {
      throw new EntityNotFoundException('a categoria');
    }
    return category;
  }
}
