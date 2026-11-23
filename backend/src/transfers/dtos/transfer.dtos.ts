import {
  type CreateTransferBody,
  TRANSACTION_DESCRIPTION_MAX_LENGTH,
  type UpdateTransferBody,
} from '@financeiro/shared';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const MAX_CENTS = 10_000_000_000_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const FIRST_OF_MONTH = /^\d{4}-\d{2}-01$/;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateTransferBodyDTO implements CreateTransferBody {
  @IsUUID('all')
  public fromAccountId!: CreateTransferBody['fromAccountId'];

  @IsUUID('all')
  public toAccountId!: CreateTransferBody['toAccountId'];

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public amountCents!: CreateTransferBody['amountCents'];

  @Matches(ISO_DATE, { message: 'transactionDate deve estar no formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  public transactionDate!: CreateTransferBody['transactionDate'];

  @Matches(FIRST_OF_MONTH, { message: 'referenceMonth deve ser o dia 1 (AAAA-MM-01)' })
  @IsISO8601({ strict: true })
  public referenceMonth!: CreateTransferBody['referenceMonth'];

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TRANSACTION_DESCRIPTION_MAX_LENGTH)
  public description!: CreateTransferBody['description'];
}

export class UpdateTransferBodyDTO extends CreateTransferBodyDTO implements UpdateTransferBody {
  @IsISO8601({ strict: true })
  public updatedAt!: UpdateTransferBody['updatedAt'];
}

export class ArchiveTransferQueryDTO {
  @IsISO8601({ strict: true })
  public updatedAt!: string;
}
