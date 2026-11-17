import { plainToInstance, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
  ValidateIf,
  validateSync,
} from 'class-validator';

export enum NodeEnvironment {
  DEVELOPMENT = 'development',
  TEST = 'test',
  PRODUCTION = 'production',
}

export enum EmailProvider {
  /** Envia de verdade pelo Resend (produção). */
  RESEND = 'resend',
  /** Só registra no log, com o link (desenvolvimento e testes). */
  LOG = 'log',
  /** Não envia nada (produção sem domínio próprio para e-mail). */
  DISABLED = 'disabled',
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

  /** Segredo somado à senha antes do bcrypt (HMAC). Mínimo de 32 caracteres. */
  @IsString()
  @MinLength(32)
  public PASSWORD_PEPPER!: string;

  /** Custo do bcrypt: 14 em produção, 4 em desenvolvimento e testes. */
  @Type(() => Number)
  @IsInt()
  @Min(4)
  @Max(16)
  public BCRYPT_COST: number = 14;

  @IsString()
  @MinLength(32)
  public JWT_SECRET!: string;

  @Type(() => Number)
  @IsInt()
  @Min(60)
  @Max(3600)
  public ACCESS_TOKEN_TTL_SECONDS: number = 900;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  public REFRESH_TOKEN_TTL_DAYS: number = 30;

  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(1440)
  public PASSWORD_RESET_TTL_MINUTES: number = 60;

  /** Endereço público do app, usado nos links dos e-mails. */
  @IsUrl({ require_tld: false })
  public APP_URL!: string;

  @IsEnum(EmailProvider)
  public EMAIL_PROVIDER: EmailProvider = EmailProvider.LOG;

  @ValidateIf((env: EnvironmentVariables) => env.EMAIL_PROVIDER === EmailProvider.RESEND)
  @IsString()
  @IsNotEmpty()
  public RESEND_API_KEY?: string;

  @ValidateIf((env: EnvironmentVariables) => env.EMAIL_PROVIDER === EmailProvider.RESEND)
  @IsString()
  @IsNotEmpty()
  public EMAIL_FROM?: string;
}

export function validateEnvironment(config: Record<string, unknown>): EnvironmentVariables {
  const variables = plainToInstance(EnvironmentVariables, config);
  const errors = validateSync(variables, { skipMissingProperties: false });

  if (variables.NODE_ENV === NodeEnvironment.PRODUCTION) {
    if (variables.EMAIL_PROVIDER === EmailProvider.LOG) {
      throw new Error('Em produção, EMAIL_PROVIDER precisa ser "resend" ou "disabled".');
    }
    if (variables.BCRYPT_COST < 14) {
      throw new Error('Em produção, BCRYPT_COST precisa ser 14 ou mais.');
    }
  }

  if (errors.length > 0) {
    const invalid = errors.map((error) => error.property).join(', ');
    throw new Error(`Variáveis de ambiente ausentes ou inválidas: ${invalid}`);
  }
  return variables;
}
