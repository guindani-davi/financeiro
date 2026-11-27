import { DomainExceptionCode } from '@financeiro/shared';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { IClock } from '../../clock/i.clock.js';
import { DomainException } from '../exceptions/domain/domain.exception.js';
import { ERROR_MESSAGES } from '../i18n/error-messages.js';
import { ApiErrorResponseModel } from '../models/api-response.model.js';

interface ResolvedError {
  readonly status: HttpStatus;
  readonly code: DomainExceptionCode;
  readonly message: string;
  readonly details: readonly string[];
}

/** Converte qualquer exceção no corpo de erro padrão `{ error, message, details?, timestamp }`. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private static readonly DOMAIN_CODE_TO_STATUS: Readonly<Record<DomainExceptionCode, HttpStatus>> =
    {
      [DomainExceptionCode.VALIDATION_FAILED]: HttpStatus.BAD_REQUEST,
      [DomainExceptionCode.ENTITY_NOT_FOUND]: HttpStatus.NOT_FOUND,
      [DomainExceptionCode.ENTITY_ALREADY_EXISTS]: HttpStatus.CONFLICT,
      [DomainExceptionCode.CONCURRENT_MODIFICATION]: HttpStatus.CONFLICT,
      [DomainExceptionCode.ROUTE_NOT_FOUND]: HttpStatus.NOT_FOUND,
      [DomainExceptionCode.UNAUTHORIZED]: HttpStatus.UNAUTHORIZED,
      [DomainExceptionCode.FORBIDDEN]: HttpStatus.FORBIDDEN,
      [DomainExceptionCode.INVALID_CREDENTIALS]: HttpStatus.UNAUTHORIZED,
      [DomainExceptionCode.INVALID_REFRESH_TOKEN]: HttpStatus.UNAUTHORIZED,
      [DomainExceptionCode.INVALID_PASSWORD_RESET_TOKEN]: HttpStatus.BAD_REQUEST,
      [DomainExceptionCode.TOO_MANY_LOGIN_ATTEMPTS]: HttpStatus.TOO_MANY_REQUESTS,
      [DomainExceptionCode.INSTITUTION_ARCHIVED]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.ACCOUNT_OWNER_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.CATEGORY_ARCHIVED]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.ACCOUNT_ARCHIVED]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.ACCOUNT_HAS_TRANSACTIONS]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.SUBCATEGORY_ARCHIVED]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.SUBCATEGORY_KIND_MISMATCH]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.SUBCATEGORY_USED_ON_SHARED_ACCOUNT]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.RECLASSIFY_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.TRANSACTION_ITEMS_SUM_MISMATCH]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.TRANSACTION_ITEMS_NOT_ALLOWED]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.PRIVATE_ITEM_ON_SHARED_ACCOUNT]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.TRANSACTION_BEFORE_OPENING_BALANCE]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.TRANSACTION_WRITE_FORBIDDEN]: HttpStatus.FORBIDDEN,
      [DomainExceptionCode.TRANSFER_SAME_ACCOUNT]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.TRANSFER_LEGS_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.ATTACHMENT_TYPE_NOT_ALLOWED]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.ATTACHMENT_TOO_LARGE]: HttpStatus.PAYLOAD_TOO_LARGE,
      [DomainExceptionCode.PLUGGY_CREDENTIALS_MISSING]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.PLUGGY_CREDENTIALS_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.PLUGGY_ITEM_NOT_FOUND]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.PLUGGY_UNAVAILABLE]: HttpStatus.BAD_GATEWAY,
      [DomainExceptionCode.ENCRYPTION_NOT_CONFIGURED]: HttpStatus.INTERNAL_SERVER_ERROR,
      [DomainExceptionCode.ACCOUNT_LINK_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.IMPORTED_TRANSACTION_LOCKED]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.MATCH_NOT_AVAILABLE]: HttpStatus.CONFLICT,
      [DomainExceptionCode.ACCOUNT_LINK_OWNER_MISMATCH]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.COMMITMENT_SUBCATEGORY_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.OCCURRENCE_TRANSACTION_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.BUDGET_CATEGORY_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.SPLIT_SHARES_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.REFUND_LINKS_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.REFUND_LINKED]: HttpStatus.CONFLICT,
      [DomainExceptionCode.REFUND_WRITE_OFF_INVALID]: HttpStatus.UNPROCESSABLE_ENTITY,
      [DomainExceptionCode.DATABASE_ERROR]: HttpStatus.INTERNAL_SERVER_ERROR,
      [DomainExceptionCode.INTERNAL_ERROR]: HttpStatus.INTERNAL_SERVER_ERROR,
    };

  private static readonly HTTP_STATUS_TO_CODE: Readonly<
    Partial<Record<number, DomainExceptionCode>>
  > = {
    [HttpStatus.BAD_REQUEST]: DomainExceptionCode.VALIDATION_FAILED,
    [HttpStatus.UNAUTHORIZED]: DomainExceptionCode.UNAUTHORIZED,
    [HttpStatus.FORBIDDEN]: DomainExceptionCode.FORBIDDEN,
    [HttpStatus.NOT_FOUND]: DomainExceptionCode.ROUTE_NOT_FOUND,
    [HttpStatus.TOO_MANY_REQUESTS]: DomainExceptionCode.TOO_MANY_LOGIN_ATTEMPTS,
    // O multer recusa arquivos acima do limite antes de chegar ao controller.
    [HttpStatus.PAYLOAD_TOO_LARGE]: DomainExceptionCode.ATTACHMENT_TOO_LARGE,
  };

  private readonly logger = new Logger(AllExceptionsFilter.name);
  private readonly clock: IClock;

  public constructor(clock: IClock) {
    this.clock = clock;
  }

  public catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const resolved = this.resolve(exception);

    if (resolved.status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const cause = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(`${resolved.code}: ${cause.message}`, cause.stack);
    } else {
      this.logger.warn(`${resolved.status} ${resolved.code}`);
    }

    response
      .status(resolved.status)
      .json(
        ApiErrorResponseModel.create(
          resolved.code,
          resolved.message,
          resolved.details,
          this.clock.nowIso(),
        ),
      );
  }

  private resolve(exception: unknown): ResolvedError {
    if (exception instanceof DomainException) {
      return {
        status: AllExceptionsFilter.DOMAIN_CODE_TO_STATUS[exception.code],
        code: exception.code,
        message: ERROR_MESSAGES[exception.code](exception.messageArgs),
        details: exception.details,
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code =
        AllExceptionsFilter.HTTP_STATUS_TO_CODE[status] ??
        (status >= HttpStatus.INTERNAL_SERVER_ERROR
          ? DomainExceptionCode.INTERNAL_ERROR
          : DomainExceptionCode.VALIDATION_FAILED);
      return { status, code, message: ERROR_MESSAGES[code]({}), details: [] };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: DomainExceptionCode.INTERNAL_ERROR,
      message: ERROR_MESSAGES[DomainExceptionCode.INTERNAL_ERROR]({}),
      details: [],
    };
  }
}
