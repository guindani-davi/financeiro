import {
  AllowanceKind,
  BudgetMode,
  BudgetScope,
  type CreateAllowanceAllocationBody,
  type SaveAllowanceBody,
  type SaveBudgetLineBody,
  type SaveBudgetOverrideBody,
  type SetBudgetModeBody,
} from '@financeiro/shared';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

/** Até R$ 100 bilhões, como nas contas. */
const MAX_CENTS = 10_000_000_000_000;
const FIRST_OF_MONTH = /^\d{4}-\d{2}-01$/;
const MONTH_MESSAGE = 'deve ser o dia 1 do mês (AAAA-MM-01)';

export class BudgetMonthParamsDTO {
  @Matches(FIRST_OF_MONTH, { message: `referenceMonth ${MONTH_MESSAGE}` })
  @IsISO8601({ strict: true })
  public referenceMonth!: string;
}

/** Escopo do orçamento (UC-45); sem ele, o total. */
export class BudgetMonthQueryDTO {
  @IsOptional()
  @IsEnum(BudgetScope)
  public scope?: BudgetScope;
}

export class BudgetOverrideParamsDTO extends BudgetMonthParamsDTO {
  @IsUUID('all')
  public categoryId!: string;
}

export class SaveBudgetLineBodyDTO implements SaveBudgetLineBody {
  @IsUUID('all')
  public categoryId!: string;

  @Matches(FIRST_OF_MONTH, { message: `validFrom ${MONTH_MESSAGE}` })
  @IsISO8601({ strict: true })
  public validFrom!: string;

  @ValidateIf((body: SaveBudgetLineBodyDTO) => body.amountCents !== null)
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public amountCents!: number | null;

  @ValidateIf((body: SaveBudgetLineBodyDTO) => body.emergencyAmountCents !== null)
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public emergencyAmountCents!: number | null;
}

export class SaveBudgetOverrideBodyDTO implements SaveBudgetOverrideBody {
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public amountCents!: number;

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public emergencyAmountCents!: number;
}

export class AllowanceSummaryQueryDTO {
  @Matches(FIRST_OF_MONTH, { message: `referenceMonth ${MONTH_MESSAGE}` })
  @IsISO8601({ strict: true })
  public referenceMonth!: string;
}

export class SaveAllowanceBodyDTO implements SaveAllowanceBody {
  @IsUUID('all')
  public userId!: string;

  @IsEnum(AllowanceKind)
  public kind!: AllowanceKind;

  @Matches(FIRST_OF_MONTH, { message: `validFrom ${MONTH_MESSAGE}` })
  @IsISO8601({ strict: true })
  public validFrom!: string;

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public amountCents!: number;
}

export class SetBudgetModeBodyDTO implements SetBudgetModeBody {
  @IsEnum(BudgetMode)
  public mode!: BudgetMode;
}

export class CreateAllowanceAllocationBodyDTO implements CreateAllowanceAllocationBody {
  @IsUUID('all')
  public reserveId!: CreateAllowanceAllocationBody['reserveId'];

  @IsUUID('all')
  public investmentMovementId!: CreateAllowanceAllocationBody['investmentMovementId'];

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public amountCents!: CreateAllowanceAllocationBody['amountCents'];
}
