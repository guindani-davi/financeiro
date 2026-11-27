import {
  type CreatePersonBody,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NOTES_MAX_LENGTH,
  PERSON_PIX_KEY_MAX_LENGTH,
  type UpdatePersonBody,
} from '@financeiro/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreatePersonBodyDTO implements CreatePersonBody {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(PERSON_NAME_MAX_LENGTH)
  public name!: string;

  @ValidateIf((body: CreatePersonBodyDTO) => body.document !== null)
  @IsString()
  @MaxLength(20)
  public document!: string | null;

  @ValidateIf((body: CreatePersonBodyDTO) => body.pixKey !== null)
  @IsString()
  @MaxLength(PERSON_PIX_KEY_MAX_LENGTH)
  public pixKey!: string | null;

  @ValidateIf((body: CreatePersonBodyDTO) => body.notes !== null)
  @IsString()
  @MaxLength(PERSON_NOTES_MAX_LENGTH)
  public notes!: string | null;
}

export class UpdatePersonBodyDTO extends CreatePersonBodyDTO implements UpdatePersonBody {
  @IsOptional()
  @IsBoolean()
  public archived?: boolean;

  @IsISO8601({ strict: true })
  public updatedAt!: string;
}
