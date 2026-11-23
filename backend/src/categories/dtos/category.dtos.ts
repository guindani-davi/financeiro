import {
  CATEGORY_NAME_MAX_LENGTH,
  CategoryKind,
  type CreateCategoryBody,
  type CreateSubcategoryBody,
  type ReclassifySubcategoryBody,
  type ReorderCategoriesBody,
  type ReorderSubcategoriesBody,
  type UpdateCategoryBody,
  type UpdateSubcategoryBody,
} from '@financeiro/shared';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Folga grande: hoje são 14 categorias e no máximo 6 subcategorias por categoria. */
const MAX_REORDER_IDS = 200;

export class CreateCategoryBodyDTO implements CreateCategoryBody {
  @IsEnum(CategoryKind)
  public kind!: CreateCategoryBody['kind'];

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(CATEGORY_NAME_MAX_LENGTH)
  public name!: CreateCategoryBody['name'];
}

export class UpdateCategoryBodyDTO implements UpdateCategoryBody {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(CATEGORY_NAME_MAX_LENGTH)
  public name?: UpdateCategoryBody['name'];

  @IsOptional()
  @IsBoolean()
  public archived?: UpdateCategoryBody['archived'];

  @IsISO8601({ strict: true })
  public updatedAt!: UpdateCategoryBody['updatedAt'];
}

export class ReorderCategoriesBodyDTO implements ReorderCategoriesBody {
  @IsEnum(CategoryKind)
  public kind!: ReorderCategoriesBody['kind'];

  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_REORDER_IDS)
  @IsUUID('all', { each: true })
  public ids!: ReorderCategoriesBody['ids'];
}

export class CreateSubcategoryBodyDTO implements CreateSubcategoryBody {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(CATEGORY_NAME_MAX_LENGTH)
  public name!: CreateSubcategoryBody['name'];

  @IsBoolean()
  public isPrivate!: CreateSubcategoryBody['isPrivate'];

  @IsBoolean()
  public isEssential!: CreateSubcategoryBody['isEssential'];
}

export class UpdateSubcategoryBodyDTO implements UpdateSubcategoryBody {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(CATEGORY_NAME_MAX_LENGTH)
  public name?: UpdateSubcategoryBody['name'];

  @IsOptional()
  @IsBoolean()
  public isPrivate?: UpdateSubcategoryBody['isPrivate'];

  @IsOptional()
  @IsBoolean()
  public isEssential?: UpdateSubcategoryBody['isEssential'];

  @IsOptional()
  @IsBoolean()
  public archived?: UpdateSubcategoryBody['archived'];

  @IsISO8601({ strict: true })
  public updatedAt!: UpdateSubcategoryBody['updatedAt'];
}

export class ReclassifySubcategoryBodyDTO implements ReclassifySubcategoryBody {
  @IsUUID('all')
  public targetSubcategoryId!: ReclassifySubcategoryBody['targetSubcategoryId'];
}

export class ReorderSubcategoriesBodyDTO implements ReorderSubcategoriesBody {
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_REORDER_IDS)
  @IsUUID('all', { each: true })
  public ids!: ReorderSubcategoriesBody['ids'];
}
