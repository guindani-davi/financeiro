import { DomainExceptionCode } from '@financeiro/shared';

export type MessageArgs = Readonly<Record<string, string | number>>;

/**
 * Base de toda falha de negócio. O `AllExceptionsFilter` converte o código em status HTTP
 * e em mensagem pt-BR (`common/i18n/error-messages.ts`).
 */
export abstract class DomainException extends Error {
  public readonly code: DomainExceptionCode;
  public readonly messageArgs: MessageArgs;
  public readonly details: readonly string[];

  protected constructor(
    code: DomainExceptionCode,
    messageArgs: MessageArgs = {},
    details: readonly string[] = [],
  ) {
    super(code);
    this.name = new.target.name;
    this.code = code;
    this.messageArgs = messageArgs;
    this.details = details;
  }
}
