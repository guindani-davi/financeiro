import {
  type CompletePasswordResetBody,
  DomainExceptionCode,
  type LoginBody,
  SafeUser,
  type StartPasswordResetBody,
} from '@financeiro/shared';
import { defer, type Observable, of, throwError } from 'rxjs';
import { ApiError } from '../core/http/api-error';
import { IAuthApi } from '../core/session/i.auth.api';
import { Session } from '../core/session/session';

export const TEST_USER = new SafeUser('user-1', 'Davi', 'davi@example.com');
export const TEST_PASSWORD = 'senha-certa-e-longa';

export function createSession(token = 'access-1'): Session {
  return new Session(token, new Date('2026-11-16T12:15:00Z'), TEST_USER);
}

/** IAuthApi em memória: o login só aceita TEST_PASSWORD; o refresh responde conforme `refreshWorks`. */
export class FakeAuthApi extends IAuthApi {
  public refreshWorks = true;
  public refreshCalls = 0;
  public logoutCalls = 0;
  public readonly resetRequests: StartPasswordResetBody[] = [];
  public readonly completedResets: CompletePasswordResetBody[] = [];

  public login(body: LoginBody): Observable<Session> {
    return body.password === TEST_PASSWORD
      ? of(createSession())
      : throwError(
          () =>
            new ApiError(
              DomainExceptionCode.INVALID_CREDENTIALS,
              'E-mail ou senha incorretos.',
              401,
            ),
        );
  }

  public refresh(): Observable<Session> {
    return defer(() => {
      this.refreshCalls++;
      return this.refreshWorks
        ? of(createSession(`access-${this.refreshCalls + 1}`))
        : throwError(
            () => new ApiError(DomainExceptionCode.INVALID_REFRESH_TOKEN, 'Sessão expirada.', 401),
          );
    });
  }

  public logout(): Observable<void> {
    this.logoutCalls++;
    return of(undefined);
  }

  public startPasswordReset(body: StartPasswordResetBody): Observable<void> {
    this.resetRequests.push(body);
    return of(undefined);
  }

  public completePasswordReset(body: CompletePasswordResetBody): Observable<void> {
    this.completedResets.push(body);
    return of(undefined);
  }
}
