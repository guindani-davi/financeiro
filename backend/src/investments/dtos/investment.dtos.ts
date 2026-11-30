import {
  type CreateInvestmentMovementBody,
  InvestmentMovementKind,
  type SaveInvestmentSnapshotBody,
} from '@financeiro/shared';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const MAX_CENTS = 10_000_000_000_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class SaveInvestmentSnapshotBodyDTO implements SaveInvestmentSnapshotBody {
  @Matches(ISO_DATE, { message: 'snapshotDate deve estar no formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  public snapshotDate!: SaveInvestmentSnapshotBody['snapshotDate'];

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public balanceCents!: SaveInvestmentSnapshotBody['balanceCents'];
}

export class CreateInvestmentMovementBodyDTO implements CreateInvestmentMovementBody {
  @IsEnum(InvestmentMovementKind)
  public kind!: CreateInvestmentMovementBody['kind'];

  @Matches(ISO_DATE, { message: 'movementDate deve estar no formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  public movementDate!: CreateInvestmentMovementBody['movementDate'];

  @IsInt()
  @Min(-MAX_CENTS)
  @Max(MAX_CENTS)
  public grossCents!: CreateInvestmentMovementBody['grossCents'];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public incomeTaxCents?: CreateInvestmentMovementBody['incomeTaxCents'];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  public iofCents?: CreateInvestmentMovementBody['iofCents'];

  @IsOptional()
  @IsUUID('all')
  public counterpartAccountId?: CreateInvestmentMovementBody['counterpartAccountId'];

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  public description?: CreateInvestmentMovementBody['description'];
}
