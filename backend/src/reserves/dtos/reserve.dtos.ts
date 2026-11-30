import {
  type AddReserveLinkBody,
  type CreateReserveBody,
  type EndReserveLinkBody,
  ReserveShareKind,
  type UpdateReserveBody,
} from '@financeiro/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

const MAX_CENTS = 10_000_000_000_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateReserveBodyDTO implements CreateReserveBody {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  public name!: CreateReserveBody['name'];

  @ValidateIf((_, value) => value !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  public description!: CreateReserveBody['description'];

  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public targetCents!: CreateReserveBody['targetCents'];

  @ValidateIf((_, value) => value !== null)
  @Matches(ISO_DATE, { message: 'targetDate deve estar no formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  public targetDate!: CreateReserveBody['targetDate'];

  @IsInt()
  @Min(0)
  @Max(99)
  public priority!: CreateReserveBody['priority'];
}

export class UpdateReserveBodyDTO extends CreateReserveBodyDTO implements UpdateReserveBody {
  @IsBoolean()
  public archived!: UpdateReserveBody['archived'];

  @IsISO8601({ strict: true })
  public updatedAt!: UpdateReserveBody['updatedAt'];
}

export class AddReserveLinkBodyDTO implements AddReserveLinkBody {
  @IsUUID('all')
  public accountId!: AddReserveLinkBody['accountId'];

  @IsEnum(ReserveShareKind)
  public shareKind!: AddReserveLinkBody['shareKind'];

  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  public shareValue!: AddReserveLinkBody['shareValue'];

  @Matches(ISO_DATE, { message: 'validFrom deve estar no formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  public validFrom!: AddReserveLinkBody['validFrom'];
}

export class EndReserveLinkBodyDTO implements EndReserveLinkBody {
  @Matches(ISO_DATE, { message: 'validTo deve estar no formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  public validTo!: EndReserveLinkBody['validTo'];
}
