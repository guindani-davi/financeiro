import {
  type CreateInstitutionBody,
  INSTITUTION_NAME_MAX_LENGTH,
  type UpdateInstitutionBody,
} from '@financeiro/shared';
import { Transform } from 'class-transformer';
import { IsBoolean, IsISO8601, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateInstitutionBodyDTO implements CreateInstitutionBody {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(INSTITUTION_NAME_MAX_LENGTH)
  public name!: CreateInstitutionBody['name'];
}

export class UpdateInstitutionBodyDTO implements UpdateInstitutionBody {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(INSTITUTION_NAME_MAX_LENGTH)
  public name?: UpdateInstitutionBody['name'];

  @IsOptional()
  @IsBoolean()
  public archived?: UpdateInstitutionBody['archived'];

  @IsISO8601({ strict: true })
  public updatedAt!: UpdateInstitutionBody['updatedAt'];
}
