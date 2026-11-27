import {
  REFUND_LINKS_MAX,
  type RefundLinkBody,
  RefundLinkKind,
  type RefundSuggestionBody,
  type SaveRefundLinksBody,
} from '@financeiro/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** Até R$ 100 bilhões, como nas contas. */
const MAX_CENTS = 10_000_000_000_000;

/** Só o alvo do tipo vem preenchido; os outros, `null`. */
export class RefundLinkBodyDTO implements RefundLinkBody {
  @IsEnum(RefundLinkKind)
  public kind!: RefundLinkKind;

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public amountCents!: number;

  @IsOptional()
  @IsUUID('all')
  public splitShareId!: string | null;

  @IsOptional()
  @IsUUID('all')
  public transactionItemId!: string | null;

  @IsOptional()
  @IsUUID('all')
  public personId!: string | null;

  @IsOptional()
  @IsUUID('all')
  public incomeSubcategoryId!: string | null;
}

export class SaveRefundLinksBodyDTO implements SaveRefundLinksBody {
  @IsArray()
  @ArrayMaxSize(REFUND_LINKS_MAX)
  @ValidateNested({ each: true })
  @Type(() => RefundLinkBodyDTO)
  public links!: RefundLinkBodyDTO[];

  @IsISO8601({ strict: true })
  public updatedAt!: string;
}

export class RefundSuggestionBodyDTO implements RefundSuggestionBody {
  @IsUUID('all')
  public refundId!: string;

  @IsString()
  @MaxLength(80)
  public targetKey!: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  public updatedAt?: string;
}

export class OpenSharesQueryDTO {
  @IsUUID('all')
  public personId!: string;
}
