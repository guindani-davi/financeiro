import {
  AdjustmentDirection,
  type CreateTransactionBody,
  type ListTransactionsQuery,
  type ManualTransactionType,
  REVIEW_BATCH_MAX,
  REVIEW_TRANSACTION_TYPES,
  type ReviewBatchBody,
  ReviewStatus,
  type ReviewTransactionBody,
  TRANSACTION_DESCRIPTION_MAX_LENGTH,
  TRANSACTION_ITEM_NOTES_MAX_LENGTH,
  TRANSACTION_ITEMS_MAX,
  type SplitShare,
  type TransactionItemBody,
  TRANSACTIONS_PAGE_LIMIT_MAX,
  TransactionType,
  type UpdateTransactionBody,
} from '@financeiro/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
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
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const FIRST_OF_MONTH = /^\d{4}-\d{2}-01$/;
const MANUAL_TYPES: ManualTransactionType[] = [
  TransactionType.EXPENSE,
  TransactionType.INCOME,
  TransactionType.ADJUSTMENT,
  TransactionType.REFUND,
];

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class SplitShareBodyDTO implements SplitShare {
  @IsUUID('all')
  public personId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public expectedAmountCents!: number;
}

export class TransactionItemBodyDTO implements TransactionItemBody {
  @IsOptional()
  @IsUUID('all')
  public id?: TransactionItemBody['id'];

  @IsUUID('all')
  public subcategoryId!: TransactionItemBody['subcategoryId'];

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public amountCents!: TransactionItemBody['amountCents'];

  @IsOptional()
  @ValidateIf((item: TransactionItemBodyDTO) => item.notes !== null)
  @IsString()
  @MaxLength(TRANSACTION_ITEM_NOTES_MAX_LENGTH)
  public notes?: TransactionItemBody['notes'];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SplitShareBodyDTO)
  public shares?: SplitShareBodyDTO[];
}

export class CreateTransactionBodyDTO implements CreateTransactionBody {
  @IsUUID('all')
  public accountId!: CreateTransactionBody['accountId'];

  @IsIn(MANUAL_TYPES)
  public type!: CreateTransactionBody['type'];

  @Matches(ISO_DATE, { message: 'transactionDate deve estar no formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  public transactionDate!: CreateTransactionBody['transactionDate'];

  @Matches(FIRST_OF_MONTH, { message: 'referenceMonth deve ser o dia 1 (AAAA-MM-01)' })
  @IsISO8601({ strict: true })
  public referenceMonth!: CreateTransactionBody['referenceMonth'];

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public amountCents!: CreateTransactionBody['amountCents'];

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TRANSACTION_DESCRIPTION_MAX_LENGTH)
  public description!: CreateTransactionBody['description'];

  @IsOptional()
  @IsEnum(AdjustmentDirection)
  public adjustmentDirection?: CreateTransactionBody['adjustmentDirection'];

  @IsArray()
  @ArrayMaxSize(TRANSACTION_ITEMS_MAX)
  @ValidateNested({ each: true })
  @Type(() => TransactionItemBodyDTO)
  public items!: TransactionItemBodyDTO[];
}

export class UpdateTransactionBodyDTO
  extends CreateTransactionBodyDTO
  implements UpdateTransactionBody
{
  @IsISO8601({ strict: true })
  public updatedAt!: UpdateTransactionBody['updatedAt'];
}

export class ReviewTransactionBodyDTO implements ReviewTransactionBody {
  @IsIn(REVIEW_TRANSACTION_TYPES)
  public type!: ReviewTransactionBody['type'];

  @Matches(FIRST_OF_MONTH, { message: 'referenceMonth deve ser o dia 1 (AAAA-MM-01)' })
  @IsISO8601({ strict: true })
  public referenceMonth!: ReviewTransactionBody['referenceMonth'];

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TRANSACTION_DESCRIPTION_MAX_LENGTH)
  public description!: ReviewTransactionBody['description'];

  @IsArray()
  @ArrayMaxSize(TRANSACTION_ITEMS_MAX)
  @ValidateNested({ each: true })
  @Type(() => TransactionItemBodyDTO)
  public items!: TransactionItemBodyDTO[];

  @IsISO8601({ strict: true })
  public updatedAt!: ReviewTransactionBody['updatedAt'];
}

export class ReviewBatchItemDTO {
  @IsUUID('all')
  public id!: string;

  @IsISO8601({ strict: true })
  public updatedAt!: string;
}

export class ReviewBatchBodyDTO implements ReviewBatchBody {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(REVIEW_BATCH_MAX)
  @ValidateNested({ each: true })
  @Type(() => ReviewBatchItemDTO)
  public transactions!: ReviewBatchItemDTO[];

  /** `null` = só confirmar as que não levam itens. A chave é obrigatória. */
  @ValidateIf((body: ReviewBatchBodyDTO) => body.subcategoryId !== null)
  @IsUUID('all')
  public subcategoryId!: string | null;
}

export class ListTransactionsQueryDTO implements ListTransactionsQuery {
  @IsOptional()
  @Matches(FIRST_OF_MONTH, { message: 'referenceMonth deve ser o dia 1 (AAAA-MM-01)' })
  public referenceMonth?: string;

  @IsOptional()
  @Matches(ISO_DATE)
  @IsISO8601({ strict: true })
  public dateFrom?: string;

  @IsOptional()
  @Matches(ISO_DATE)
  @IsISO8601({ strict: true })
  public dateTo?: string;

  @IsOptional()
  @IsUUID('all')
  public accountId?: string;

  /** Id de usuário ou `shared`. */
  @IsOptional()
  @ValidateIf((query: ListTransactionsQueryDTO) => query.owner !== 'shared')
  @IsUUID('all')
  public owner?: string;

  @IsOptional()
  @IsEnum(TransactionType)
  public type?: TransactionType;

  @IsOptional()
  @IsUUID('all')
  public subcategoryId?: string;

  @IsOptional()
  @IsEnum(ReviewStatus)
  public reviewStatus?: ReviewStatus;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  public search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  public page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(TRANSACTIONS_PAGE_LIMIT_MAX)
  public limit?: number;
}

export class ArchiveTransactionQueryDTO {
  @IsISO8601({ strict: true })
  public updatedAt!: string;
}
