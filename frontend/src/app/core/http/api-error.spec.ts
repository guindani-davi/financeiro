import { HttpErrorResponse } from '@angular/common/http';
import { DomainExceptionCode } from '@financeiro/shared';
import { ApiError, errorMessageOf } from './api-error';

describe('ApiError', () => {
  it('usa o código e a mensagem do corpo de erro da API', () => {
    const error = ApiError.fromHttpError(
      new HttpErrorResponse({
        status: 409,
        error: {
          error: DomainExceptionCode.CONCURRENT_MODIFICATION,
          message: 'Este registro foi alterado por outra pessoa.',
          timestamp: '2026-11-16T12:00:00Z',
        },
      }),
    );
    expect(error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)).toBe(true);
    expect(error.status).toBe(409);
    expect(errorMessageOf(error)).toBe('Este registro foi alterado por outra pessoa.');
  });

  it('explica a falta de conexão', () => {
    const error = ApiError.fromHttpError(new HttpErrorResponse({ status: 0 }));
    expect(error.message).toContain('Sem conexão');
  });

  it('cai numa mensagem genérica quando o corpo não é da API', () => {
    const error = ApiError.fromHttpError(new HttpErrorResponse({ status: 502, error: '<html>' }));
    expect(error.code).toBe(DomainExceptionCode.INTERNAL_ERROR);
    expect(errorMessageOf(new TypeError('x'))).toBe('Ocorreu um erro inesperado. Tente de novo.');
  });
});
