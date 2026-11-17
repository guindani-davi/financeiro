import { plainToInstance, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUrl,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export enum NodeEnvironment {
  DEVELOPMENT = 'development',
  TEST = 'test',
  PRODUCTION = 'production',
}

/** Variáveis de ambiente aceitas pela API. Se faltar alguma ou estiver inválida, a API não sobe. */
export class EnvironmentVariables {
  @IsEnum(NodeEnvironment)
  public NODE_ENV!: NodeEnvironment;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  public PORT: number = 3000;

  @IsUrl({ require_tld: false })
  public SUPABASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  public SUPABASE_SECRET_KEY!: string;
}

export function validateEnvironment(config: Record<string, unknown>): EnvironmentVariables {
  const variables = plainToInstance(EnvironmentVariables, config);
  const errors = validateSync(variables, { skipMissingProperties: false });

  if (errors.length > 0) {
    const invalid = errors.map((error) => error.property).join(', ');
    throw new Error(`Variáveis de ambiente ausentes ou inválidas: ${invalid}`);
  }
  return variables;
}
