import {
  ACCOUNT_NICKNAME_MAX_LENGTH,
  AccountType,
  type CreateAccountBody,
  type UpdateAccountBody,
} from '@financeiro/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

/** Até R$ 100 bilhões: muito além de qualquer conta real, longe do limite do `bigint`. */
const MAX_ABS_CENTS = 10_000_000_000_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateAccountBodyDTO implements CreateAccountBody {
  /** `null` = conta do casal. A chave é obrigatória. */
  @ValidateIf((body: CreateAccountBodyDTO) => body.ownerId !== null)
  @IsUUID('all')
  public ownerId!: CreateAccountBody['ownerId'];

  @IsUUID('all')
  public institutionId!: CreateAccountBody['institutionId'];

  @IsEnum(AccountType)
  public type!: CreateAccountBody['type'];

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(ACCOUNT_NICKNAME_MAX_LENGTH)
  public nickname!: CreateAccountBody['nickname'];

  @IsInt()
  @Min(-MAX_ABS_CENTS)
  @Max(MAX_ABS_CENTS)
  public openingBalanceCents!: CreateAccountBody['openingBalanceCents'];

  @Matches(ISO_DATE, { message: 'openingBalanceDate deve estar no formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  public openingBalanceDate!: CreateAccountBody['openingBalanceDate'];

  /** Cartão: dia do fechamento (os dois dias juntos). */
  @IsOptional()
  @ValidateIf((body: CreateAccountBodyDTO) => body.closingDay !== null)
  @IsInt()
  @Min(1)
  @Max(31)
  public closingDay?: CreateAccountBody['closingDay'];

  @IsOptional()
  @ValidateIf((body: CreateAccountBodyDTO) => body.dueDay !== null)
  @IsInt()
  @Min(1)
  @Max(31)
  public dueDay?: CreateAccountBody['dueDay'];
}

export class UpdateAccountBodyDTO implements UpdateAccountBody {
  @IsOptional()
  @ValidateIf((body: UpdateAccountBodyDTO) => body.ownerId !== null)
  @IsUUID('all')
  public ownerId?: UpdateAccountBody['ownerId'];

  @IsOptional()
  @IsUUID('all')
  public institutionId?: UpdateAccountBody['institutionId'];

  @IsOptional()
  @IsEnum(AccountType)
  public type?: UpdateAccountBody['type'];

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(ACCOUNT_NICKNAME_MAX_LENGTH)
  public nickname?: UpdateAccountBody['nickname'];

  @IsOptional()
  @IsInt()
  @Min(-MAX_ABS_CENTS)
  @Max(MAX_ABS_CENTS)
  public openingBalanceCents?: UpdateAccountBody['openingBalanceCents'];

  @IsOptional()
  @Matches(ISO_DATE, { message: 'openingBalanceDate deve estar no formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  public openingBalanceDate?: UpdateAccountBody['openingBalanceDate'];

  @IsOptional()
  @ValidateIf((body: UpdateAccountBodyDTO) => body.closingDay !== null)
  @IsInt()
  @Min(1)
  @Max(31)
  public closingDay?: UpdateAccountBody['closingDay'];

  @IsOptional()
  @ValidateIf((body: UpdateAccountBodyDTO) => body.dueDay !== null)
  @IsInt()
  @Min(1)
  @Max(31)
  public dueDay?: UpdateAccountBody['dueDay'];

  @IsOptional()
  @IsBoolean()
  public archived?: UpdateAccountBody['archived'];

  @IsISO8601({ strict: true })
  public updatedAt!: UpdateAccountBody['updatedAt'];
}
