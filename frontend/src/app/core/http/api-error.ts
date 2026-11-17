import { HttpErrorResponse } from '@angular/common/http';
import { type ApiErrorResponse, DomainExceptionCode } from '@financeiro/shared';

const OFFLINE_MESSAGE = 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
const UNEXPECTED_MESSAGE = 'Ocorreu um erro inesperado. Tente de novo.';

/** Erro de uma chamada à API, já com a mensagem em português vinda do back-end. */
export class ApiError extends Error {
  public constructor(
    public readonly code: DomainExceptionCode,
    message: string,
    public readonly status: number,
    public readonly details: readonly string[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  public static fromHttpError(error: HttpErrorResponse): ApiError {
    if (error.status === 0) {
      return new ApiError(DomainExceptionCode.INTERNAL_ERROR, OFFLINE_MESSAGE, 0);
    }
    const body = error.error as Partial<ApiErrorResponse> | null;
    if (body && typeof body.error === 'string' && typeof body.message === 'string') {
      return new ApiError(body.error, body.message, error.status, body.details ?? []);
    }
    return new ApiError(DomainExceptionCode.INTERNAL_ERROR, UNEXPECTED_MESSAGE, error.status);
  }

  public is(code: DomainExceptionCode): boolean {
    return this.code === code;
  }
}

/** Mensagem para exibir de qualquer erro capturado. */
export function errorMessageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : UNEXPECTED_MESSAGE;
}
