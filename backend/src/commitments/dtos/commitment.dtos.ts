import {
  CategoryKind,
  COMMITMENT_MAX_REMINDER_DAYS,
  COMMITMENT_NAME_MAX_LENGTH,
  CommitmentAmountType,
  type CreateCommitmentBody,
  type DismissOccurrenceSuggestionBody,
  OCCURRENCE_NOTES_MAX_LENGTH,
  PaymentMethod,
  type ReopenOccurrenceBody,
  type SettleOccurrenceBody,
  type SkipOccurrenceBody,
  type UpdateCommitmentBody,
  type UpdateOccurrenceBody,
} from '@financeiro/shared';
import { Transform, Type } from 'class-transformer';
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
  ValidateNested,
} from 'class-validator';

/** Até R$ 100 bilhões, como nas contas. */
const MAX_CENTS = 10_000_000_000_000;
const FIRST_OF_MONTH = /^\d{4}-\d{2}-01$/;
const MONTH_MESSAGE = 'deve ser o dia 1 do mês (AAAA-MM-01)';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

class CommitmentFieldsDTO {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(COMMITMENT_NAME_MAX_LENGTH)
  public name!: string;

  @IsUUID('all')
  public subcategoryId!: string;

  @IsInt()
  @Min(1)
  @Max(31)
  public dueDay!: number;

  @IsEnum(CommitmentAmountType)
  public amountType!: CommitmentAmountType;

  @ValidateIf((body: CommitmentFieldsDTO) => body.payerId !== null)
  @IsUUID('all')
  public payerId!: string | null;

  @ValidateIf((body: CommitmentFieldsDTO) => body.defaultAccountId !== null)
  @IsUUID('all')
  public defaultAccountId!: string | null;

  @ValidateIf((body: CommitmentFieldsDTO) => body.paymentMethod !== null)
  @IsEnum(PaymentMethod)
  public paymentMethod!: PaymentMethod | null;

  @IsBoolean()
  public isEssential!: boolean;

  @IsInt()
  @Min(0)
  @Max(COMMITMENT_MAX_REMINDER_DAYS)
  public reminderDaysBefore!: number;
}

export class CreateCommitmentBodyDTO extends CommitmentFieldsDTO implements CreateCommitmentBody {
  @IsEnum(CategoryKind)
  public kind!: CategoryKind;

  @Matches(FIRST_OF_MONTH, { message: `startMonth ${MONTH_MESSAGE}` })
  @IsISO8601({ strict: true })
  public startMonth!: string;

  @ValidateIf((body: CreateCommitmentBodyDTO) => body.amountCents !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public amountCents!: number | null;
}

export class CommitmentAmountDTO {
  @Matches(FIRST_OF_MONTH, { message: `validFrom ${MONTH_MESSAGE}` })
  @IsISO8601({ strict: true })
  public validFrom!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public amountCents!: number;
}

export class UpdateCommitmentBodyDTO extends CommitmentFieldsDTO implements UpdateCommitmentBody {
  @ValidateIf((body: UpdateCommitmentBodyDTO) => body.newAmount !== null)
  @ValidateNested()
  @Type(() => CommitmentAmountDTO)
  public newAmount!: CommitmentAmountDTO | null;

  @IsOptional()
  @IsBoolean()
  public archived?: boolean;

  @IsISO8601({ strict: true })
  public updatedAt!: string;
}

export class OccurrencesQueryDTO {
  @Matches(FIRST_OF_MONTH, { message: `referenceMonth ${MONTH_MESSAGE}` })
  @IsISO8601({ strict: true })
  public referenceMonth!: string;
}

export class DismissOccurrenceSuggestionBodyDTO implements DismissOccurrenceSuggestionBody {
  @IsUUID('all')
  public occurrenceId!: string;

  @IsUUID('all')
  public transactionId!: string;
}

export class SettleOccurrenceBodyDTO implements SettleOccurrenceBody {
  @IsUUID('all')
  public transactionId!: string;

  @IsISO8601({ strict: true })
  public updatedAt!: string;
}

export class SkipOccurrenceBodyDTO implements SkipOccurrenceBody {
  @ValidateIf((body: SkipOccurrenceBodyDTO) => body.notes !== null)
  @IsString()
  @MaxLength(OCCURRENCE_NOTES_MAX_LENGTH)
  public notes!: string | null;

  @IsISO8601({ strict: true })
  public updatedAt!: string;
}

export class ReopenOccurrenceBodyDTO implements ReopenOccurrenceBody {
  @IsISO8601({ strict: true })
  public updatedAt!: string;
}

export class UpdateOccurrenceBodyDTO implements UpdateOccurrenceBody {
  @ValidateIf((body: UpdateOccurrenceBodyDTO) => body.expectedAmountCents !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public expectedAmountCents!: number | null;

  @ValidateIf((body: UpdateOccurrenceBodyDTO) => body.notes !== null)
  @IsString()
  @MaxLength(OCCURRENCE_NOTES_MAX_LENGTH)
  public notes!: string | null;

  @IsISO8601({ strict: true })
  public updatedAt!: string;
}
