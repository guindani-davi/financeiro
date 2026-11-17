import type {
  CompletePasswordResetBody,
  LoginBody,
  StartPasswordResetBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';
import type { Session } from './session';

/** Contrato das rotas /api/auth. O refresh token viaja sozinho no cookie. */
export abstract class IAuthApi {
  public abstract login(body: LoginBody): Observable<Session>;

  public abstract refresh(): Observable<Session>;

  public abstract logout(): Observable<void>;

  public abstract startPasswordReset(body: StartPasswordResetBody): Observable<void>;

  public abstract completePasswordReset(body: CompletePasswordResetBody): Observable<void>;
}
