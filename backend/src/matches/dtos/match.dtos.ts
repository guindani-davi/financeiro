import { type AcceptMatchBody, MatchKind, type MatchRef } from '@financeiro/shared';
import { IsEnum, IsISO8601, IsUUID } from 'class-validator';

export class MatchRefDTO implements MatchRef {
  @IsEnum(MatchKind)
  public kind!: MatchKind;

  @IsUUID('all')
  public firstId!: string;

  @IsUUID('all')
  public secondId!: string;
}

export class AcceptMatchBodyDTO extends MatchRefDTO implements AcceptMatchBody {
  @IsISO8601({ strict: true })
  public firstUpdatedAt!: string;

  @IsISO8601({ strict: true })
  public secondUpdatedAt!: string;
}
