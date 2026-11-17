import type { HttpInterceptorFn } from '@angular/common/http';
import { CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE } from '@financeiro/shared';

/** Cabeçalho que a API exige nas rotas de autenticação (proteção contra CSRF). */
export const clientHeaderInterceptor: HttpInterceptorFn = (request, next) =>
  next(
    request.url.startsWith('/api')
      ? request.clone({ setHeaders: { [CLIENT_HEADER_NAME]: CLIENT_HEADER_VALUE } })
      : request,
  );
