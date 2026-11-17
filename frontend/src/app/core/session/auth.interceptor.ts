import { HttpErrorResponse, type HttpInterceptorFn, type HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { SessionStore } from './session.store';
import { TokenRefresher } from './token-refresher';

const AUTH_ROUTES = '/api/auth/';

function withToken(request: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
}

/**
 * Coloca o access token nas chamadas à API. Num 401, renova a sessão e repete a chamada
 * uma única vez. Se a renovação falhar, limpa a sessão e manda para o login.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api') || request.url.startsWith(AUTH_ROUTES)) {
    return next(request);
  }

  const session = inject(SessionStore);
  const refresher = inject(TokenRefresher);
  const router = inject(Router);

  return next(withToken(request, session.accessToken())).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      return from(refresher.refresh()).pipe(
        switchMap((renewed) => {
          if (!renewed) {
            void router.navigateByUrl('/login');
            return throwError(() => error);
          }
          return next(withToken(request, session.accessToken()));
        }),
      );
    }),
  );
};
