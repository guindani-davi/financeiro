import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { ApiError } from './api-error';

/** Converte toda falha de chamada à API em `ApiError`. É o interceptor mais externo. */
export const errorInterceptor: HttpInterceptorFn = (request, next) =>
  next(request).pipe(
    catchError((error: unknown) =>
      throwError(() =>
        error instanceof HttpErrorResponse && request.url.startsWith('/api')
          ? ApiError.fromHttpError(error)
          : error,
      ),
    ),
  );
