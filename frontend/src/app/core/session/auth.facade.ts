import { inject, Service } from '@angular/core';
import type {
  CompletePasswordResetBody,
  LoginBody,
  StartPasswordResetBody,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { IAuthApi } from './i.auth.api';
import { SessionStore } from './session.store';

/** Ações de autenticação usadas pelas telas. Os erros chegam como `ApiError`. */
@Service()
export class AuthFacade {
  private readonly authApi = inject(IAuthApi);
  private readonly session = inject(SessionStore);

  public async login(body: LoginBody): Promise<void> {
    this.session.start(await firstValueFrom(this.authApi.login(body)));
  }

  public async logout(): Promise<void> {
    try {
      await firstValueFrom(this.authApi.logout());
    } finally {
      this.session.clear();
    }
  }

  public startPasswordReset(body: StartPasswordResetBody): Promise<void> {
    return firstValueFrom(this.authApi.startPasswordReset(body));
  }

  public completePasswordReset(body: CompletePasswordResetBody): Promise<void> {
    return firstValueFrom(this.authApi.completePasswordReset(body));
  }
}
