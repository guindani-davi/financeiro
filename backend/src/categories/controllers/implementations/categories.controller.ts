import type { Category, ReclassifySubcategoryResponse, Subcategory } from '@financeiro/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import {
  CreateCategoryBodyDTO,
  CreateSubcategoryBodyDTO,
  ReclassifySubcategoryBodyDTO,
  ReorderCategoriesBodyDTO,
  ReorderSubcategoriesBodyDTO,
  UpdateCategoryBodyDTO,
  UpdateSubcategoryBodyDTO,
} from '../../dtos/category.dtos.js';
import { ICategoriesService } from '../../services/i.categories.service.js';
import { ICategoriesController, ISubcategoriesController } from '../i.categories.controller.js';

@Controller('categories')
export class CategoriesController extends ICategoriesController {
  private readonly categoriesService: ICategoriesService;

  public constructor(categoriesService: ICategoriesService) {
    super();
    this.categoriesService = categoriesService;
  }

  @Get()
  public listTree(): Promise<Category[]> {
    return this.categoriesService.listTree();
  }

  @Post()
  public createCategory(
    @Body() body: CreateCategoryBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Category> {
    return this.categoriesService.createCategory(body, context);
  }

  @Put('order')
  public reorderCategories(
    @Body() body: ReorderCategoriesBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Category[]> {
    return this.categoriesService.reorderCategories(body, context);
  }

  @Patch(':id')
  public updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateCategoryBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Category> {
    return this.categoriesService.updateCategory(id, body, context);
  }

  @Post(':id/subcategories')
  public createSubcategory(
    @Param('id', ParseUUIDPipe) categoryId: string,
    @Body() body: CreateSubcategoryBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Subcategory> {
    return this.categoriesService.createSubcategory(categoryId, body, context);
  }

  @Put(':id/subcategories/order')
  public reorderSubcategories(
    @Param('id', ParseUUIDPipe) categoryId: string,
    @Body() body: ReorderSubcategoriesBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Category> {
    return this.categoriesService.reorderSubcategories(categoryId, body, context);
  }
}

@Controller('subcategories')
export class SubcategoriesController extends ISubcategoriesController {
  private readonly categoriesService: ICategoriesService;

  public constructor(categoriesService: ICategoriesService) {
    super();
    this.categoriesService = categoriesService;
  }

  @Patch(':id')
  public update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateSubcategoryBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Subcategory> {
    return this.categoriesService.updateSubcategory(id, body, context);
  }

  @Post(':id/reclassify')
  @HttpCode(HttpStatus.OK)
  public reclassify(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReclassifySubcategoryBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<ReclassifySubcategoryResponse> {
    return this.categoriesService.reclassify(id, body, context);
  }
}
