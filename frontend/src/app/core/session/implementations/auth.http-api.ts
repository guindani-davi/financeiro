import { inject, Injectable } from '@angular/core';
import {
  type CompletePasswordResetBody,
  type LoginBody,
  SafeUser,
  type SessionResponse,
  type StartPasswordResetBody,
} from '@financeiro/shared';
import { map, type Observable } from 'rxjs';
import { ApiClient } from '../../http/api-client';
import { IAuthApi } from '../i.auth.api';
import { Session } from '../session';

@Injectable()
export class AuthHttpApi extends IAuthApi {
  private readonly api = inject(ApiClient);

  public login(body: LoginBody): Observable<Session> {
    return this.api.post<SessionResponse>('/auth/login', body).pipe(map(toSession));
  }

  public refresh(): Observable<Session> {
    return this.api.post<SessionResponse>('/auth/refresh').pipe(map(toSession));
  }

  public logout(): Observable<void> {
    return this.api.postWithoutContent('/auth/logout');
  }

  public startPasswordReset(body: StartPasswordResetBody): Observable<void> {
    return this.api.postWithoutContent('/auth/password-reset/start', body);
  }

  public completePasswordReset(body: CompletePasswordResetBody): Observable<void> {
    return this.api.postWithoutContent('/auth/password-reset/complete', body);
  }
}

function toSession(response: SessionResponse): Session {
  return new Session(
    response.accessToken,
    new Date(response.accessTokenExpiresAt),
    new SafeUser(response.user.id, response.user.name, response.user.email),
  );
}
