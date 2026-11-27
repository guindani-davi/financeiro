import { type CreateWriteOffBody, WRITE_OFF_REASON_MAX_LENGTH } from '@financeiro/shared';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

/** Até R$ 100 bilhões, como nas contas. */
const MAX_CENTS = 10_000_000_000_000;
const FIRST_OF_MONTH = /^\d{4}-\d{2}-01$/;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateWriteOffBodyDTO implements CreateWriteOffBody {
  @IsUUID('all')
  public splitShareId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public amountCents!: number;

  @IsUUID('all')
  public subcategoryId!: string;

  @Matches(FIRST_OF_MONTH, { message: 'referenceMonth deve ser o dia 1 (AAAA-MM-01)' })
  @IsISO8601({ strict: true })
  public referenceMonth!: string;

  @IsOptional()
  @Transform(trim)
  @ValidateIf((body: CreateWriteOffBodyDTO) => body.reason !== null)
  @IsString()
  @MaxLength(WRITE_OFF_REASON_MAX_LENGTH)
  public reason!: string | null;
}

export class UndoWriteOffQueryDTO {
  @IsISO8601({ strict: true })
  public updatedAt!: string;
}
