import { plainToInstance, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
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
  /** Envia de verdade pelo Mailgun (produção; com o sandbox, só para destinatários autorizados). */
  MAILGUN = 'mailgun',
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

  /**
   * Chave de 32 bytes (base64) que cifra os segredos de terceiros (Client Secret do Pluggy).
   * Opcional: sem ela, só as rotas do Open Finance falham (ENCRYPTION_NOT_CONFIGURED).
   */
  @IsOptional()
  @Matches(/^[A-Za-z0-9+/]{43}=$/, { message: 'ENCRYPTION_KEY deve ter 32 bytes em base64' })
  public ENCRYPTION_KEY?: string;

  /**
   * Segredo que o cron da Vercel manda em `Authorization: Bearer`. Opcional: sem ele, a rota do
   * cron responde 401 e nada é sincronizado sozinho.
   */
  @IsOptional()
  @IsString()
  @MinLength(32)
  public CRON_SECRET?: string;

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

  @ValidateIf((env: EnvironmentVariables) => env.EMAIL_PROVIDER === EmailProvider.MAILGUN)
  @IsString()
  @IsNotEmpty()
  public MAILGUN_API_KEY?: string;

  /** Domínio de envio no Mailgun (ex.: sandbox….mailgun.org). */
  @ValidateIf((env: EnvironmentVariables) => env.EMAIL_PROVIDER === EmailProvider.MAILGUN)
  @IsString()
  @IsNotEmpty()
  public MAILGUN_DOMAIN?: string;

  /** Região da conta: https://api.mailgun.net (EUA, padrão) ou https://api.eu.mailgun.net. */
  @IsUrl()
  public MAILGUN_API_URL: string = 'https://api.mailgun.net';

  /** Remetente, ex.: "Financeiro <postmaster@sandbox….mailgun.org>". */
  @ValidateIf((env: EnvironmentVariables) =>
    [EmailProvider.RESEND, EmailProvider.MAILGUN].includes(env.EMAIL_PROVIDER),
  )
  @IsString()
  @IsNotEmpty()
  public EMAIL_FROM?: string;
}

export function validateEnvironment(config: Record<string, unknown>): EnvironmentVariables {
  const variables = plainToInstance(EnvironmentVariables, config);
  const errors = validateSync(variables, { skipMissingProperties: false });

  if (variables.NODE_ENV === NodeEnvironment.PRODUCTION) {
    if (variables.EMAIL_PROVIDER === EmailProvider.LOG) {
      throw new Error('Em produção, EMAIL_PROVIDER precisa ser "resend", "mailgun" ou "disabled".');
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
