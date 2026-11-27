import {
  type CreateRuleBody,
  REVIEW_TRANSACTION_TYPES,
  RULE_NAME_MAX_LENGTH,
  RULE_TEXT_MAX_LENGTH,
  type RuleActions,
  type RuleConditions,
  RuleDirection,
  type UpdateRuleBody,
} from '@financeiro/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

/** Até R$ 100 bilhões, como nas contas. */
const MAX_CENTS = 10_000_000_000_000;
const DOCUMENT_MAX_LENGTH = 30;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Cada condição é obrigatória como chave; `null` = não usar. */
export class RuleConditionsDTO implements RuleConditions {
  @ValidateIf((c: RuleConditionsDTO) => c.accountId !== null)
  @IsUUID('all')
  public accountId!: string | null;

  @ValidateIf((c: RuleConditionsDTO) => c.descriptionContains !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(RULE_TEXT_MAX_LENGTH)
  public descriptionContains!: string | null;

  @ValidateIf((c: RuleConditionsDTO) => c.providerCategory !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(RULE_TEXT_MAX_LENGTH)
  public providerCategory!: string | null;

  @ValidateIf((c: RuleConditionsDTO) => c.counterpartyDocument !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(DOCUMENT_MAX_LENGTH)
  public counterpartyDocument!: string | null;

  @ValidateIf((c: RuleConditionsDTO) => c.direction !== null)
  @IsEnum(RuleDirection)
  public direction!: RuleDirection | null;

  @ValidateIf((c: RuleConditionsDTO) => c.minAmountCents !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public minAmountCents!: number | null;

  @ValidateIf((c: RuleConditionsDTO) => c.maxAmountCents !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public maxAmountCents!: number | null;
}

export class RuleActionsDTO implements RuleActions {
  @ValidateIf((a: RuleActionsDTO) => a.type !== null)
  @IsIn(REVIEW_TRANSACTION_TYPES)
  public type!: RuleActions['type'];

  @ValidateIf((a: RuleActionsDTO) => a.subcategoryId !== null)
  @IsUUID('all')
  public subcategoryId!: string | null;

  @IsBoolean()
  public markReviewed!: boolean;

  /** Opcional: ausente = sem compromisso. */
  @IsOptional()
  @IsUUID('all')
  public commitmentId!: string | null;
}

export class CreateRuleBodyDTO implements CreateRuleBody {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(RULE_NAME_MAX_LENGTH)
  public name!: string;

  @IsInt()
  @Min(0)
  @Max(9999)
  public priority!: number;

  @IsBoolean()
  public isActive!: boolean;

  @IsDefined()
  @ValidateNested()
  @Type(() => RuleConditionsDTO)
  public conditions!: RuleConditionsDTO;

  @IsDefined()
  @ValidateNested()
  @Type(() => RuleActionsDTO)
  public actions!: RuleActionsDTO;
}

export class UpdateRuleBodyDTO extends CreateRuleBodyDTO implements UpdateRuleBody {
  @IsOptional()
  @IsBoolean()
  public archived?: boolean;

  @IsISO8601({ strict: true })
  public updatedAt!: string;
}
