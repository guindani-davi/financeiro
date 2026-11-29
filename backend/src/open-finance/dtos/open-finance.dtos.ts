import {
  ACCOUNT_NICKNAME_MAX_LENGTH,
  type BackfillAccountBody,
  type CreateConnectionBody,
  type ProviderAccountLink,
  type SaveConnectionLinksBody,
  type SavePluggyCredentialsBody,
  type UpdateConnectionBody,
} from '@financeiro/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/** Ids do Pluggy são UUIDs; folga para não depender do formato. */
const EXTERNAL_ID_MAX_LENGTH = 100;
const SECRET_MAX_LENGTH = 200;
const MAX_LINKS = 50;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class SavePluggyCredentialsBodyDTO implements SavePluggyCredentialsBody {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(EXTERNAL_ID_MAX_LENGTH)
  public clientId!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(SECRET_MAX_LENGTH)
  public clientSecret!: string;
}

export class CreateConnectionBodyDTO implements CreateConnectionBody {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(EXTERNAL_ID_MAX_LENGTH)
  public externalItemId!: string;

  @IsUUID('all')
  public institutionId!: string;
}

export class UpdateConnectionBodyDTO implements UpdateConnectionBody {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(EXTERNAL_ID_MAX_LENGTH)
  public externalItemId?: string;

  @IsOptional()
  @IsUUID('all')
  public institutionId?: string;

  @IsOptional()
  @IsBoolean()
  public archived?: boolean;

  @IsISO8601({ strict: true })
  public updatedAt!: string;
}

export class ProviderAccountLinkDTO implements ProviderAccountLink {
  @IsString()
  @IsNotEmpty()
  @MaxLength(EXTERNAL_ID_MAX_LENGTH)
  public externalId!: string;

  @IsOptional()
  @IsUUID('all')
  public accountId?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(ACCOUNT_NICKNAME_MAX_LENGTH)
  public createNickname?: string;
}

export class SaveConnectionLinksBodyDTO implements SaveConnectionLinksBody {
  @IsArray()
  @ArrayMaxSize(MAX_LINKS)
  @ValidateNested({ each: true })
  @Type(() => ProviderAccountLinkDTO)
  public links!: ProviderAccountLinkDTO[];
}

export class BackfillAccountBodyDTO implements BackfillAccountBody {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'fromDate deve estar no formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  public fromDate!: string;
}
