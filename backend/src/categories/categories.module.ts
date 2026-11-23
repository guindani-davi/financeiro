import { Module } from '@nestjs/common';
import {
  CategoriesController,
  SubcategoriesController,
} from './controllers/implementations/categories.controller.js';
import { CategoryMapper } from './mappers/category.mapper.js';
import { ICategoriesRepository } from './repositories/i.categories.repository.js';
import { CategoriesRepository } from './repositories/implementations/categories.repository.js';
import { ICategoriesService } from './services/i.categories.service.js';
import { CategoriesService } from './services/implementations/categories.service.js';

@Module({
  controllers: [CategoriesController, SubcategoriesController],
  providers: [
    CategoryMapper,
    { provide: ICategoriesRepository, useClass: CategoriesRepository },
    { provide: ICategoriesService, useClass: CategoriesService },
  ],
  exports: [ICategoriesService],
})
export class CategoriesModule {}
