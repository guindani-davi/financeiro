import {
  type CreateFinancingPrepaymentBody,
  FinancingPrepaymentMode,
  type SaveFinancingContractBody,
  type SaveFinancingInstallmentBody,
} from '@financeiro/shared';
import { Type } from 'class-transformer';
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

const MAX_CENTS = 10_000_000_000_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const dateMessage = (field: string) => ({ message: `${field} deve estar no formato AAAA-MM-DD` });

export class SaveFinancingContractBodyDTO implements SaveFinancingContractBody {
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public principalCents!: SaveFinancingContractBody['principalCents'];

  @Matches(ISO_DATE, dateMessage('contractDate'))
  @IsISO8601({ strict: true })
  public contractDate!: SaveFinancingContractBody['contractDate'];

  @IsInt()
  @Min(0)
  @Max(10_000)
  public annualRateBp!: SaveFinancingContractBody['annualRateBp'];

  @IsInt()
  @Min(1)
  @Max(600)
  public termMonths!: SaveFinancingContractBody['termMonths'];

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public initialBalanceCents!: SaveFinancingContractBody['initialBalanceCents'];

  @IsInt()
  @Min(1)
  @Max(600)
  public firstInstallmentNumber!: SaveFinancingContractBody['firstInstallmentNumber'];

  @Matches(ISO_DATE, dateMessage('firstDueDate'))
  @IsISO8601({ strict: true })
  public firstDueDate!: SaveFinancingContractBody['firstDueDate'];

  @IsOptional()
  @IsISO8601({ strict: true })
  public updatedAt?: SaveFinancingContractBody['updatedAt'];
}

export class SaveFinancingInstallmentBodyDTO implements SaveFinancingInstallmentBody {
  @IsInt()
  @Min(1)
  @Max(600)
  public number!: SaveFinancingInstallmentBody['number'];

  @Matches(ISO_DATE, dateMessage('dueDate'))
  @IsISO8601({ strict: true })
  public dueDate!: SaveFinancingInstallmentBody['dueDate'];

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public totalCents!: SaveFinancingInstallmentBody['totalCents'];

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public amortizationCents!: SaveFinancingInstallmentBody['amortizationCents'];

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public interestCents!: SaveFinancingInstallmentBody['interestCents'];

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public insuranceCents!: SaveFinancingInstallmentBody['insuranceCents'];

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public feesCents!: SaveFinancingInstallmentBody['feesCents'];

  @ValidateIf((_, value) => value !== null)
  @Matches(ISO_DATE, dateMessage('paidOn'))
  @IsISO8601({ strict: true })
  public paidOn!: SaveFinancingInstallmentBody['paidOn'];

  @ValidateIf((_, value) => value !== null)
  @IsUUID('all')
  public transactionId!: SaveFinancingInstallmentBody['transactionId'];
}

export class CreateFinancingPrepaymentBodyDTO implements CreateFinancingPrepaymentBody {
  @Matches(ISO_DATE, dateMessage('prepaidOn'))
  @IsISO8601({ strict: true })
  public prepaidOn!: CreateFinancingPrepaymentBody['prepaidOn'];

  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public amountCents!: CreateFinancingPrepaymentBody['amountCents'];

  @IsEnum(FinancingPrepaymentMode)
  public mode!: CreateFinancingPrepaymentBody['mode'];

  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public reportedBalanceCents!: CreateFinancingPrepaymentBody['reportedBalanceCents'];

  @IsUUID('all')
  public counterpartAccountId!: CreateFinancingPrepaymentBody['counterpartAccountId'];
}

export class PaymentCandidatesQueryDTO {
  @Matches(ISO_DATE, dateMessage('dueDate'))
  @IsISO8601({ strict: true })
  public dueDate!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public totalCents!: number;
}
