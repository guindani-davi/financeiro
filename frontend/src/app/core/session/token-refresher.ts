import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { IAuthApi } from './i.auth.api';
import { SessionStore } from './session.store';

/**
 * Renova a sessão usando o cookie do refresh token.
 * - Na mesma aba: chamadas simultâneas compartilham uma única renovação.
 * - Entre abas: a Web Locks API faz uma aba esperar a outra. Sem isso, duas abas
 *   apresentariam o mesmo refresh token e o back-end trataria o segundo uso como roubo.
 */
@Service()
export class TokenRefresher {
  public static readonly LOCK_NAME = 'financeiro-session-refresh';

  private readonly authApi = inject(IAuthApi);
  private readonly session = inject(SessionStore);
  private inFlight: Promise<boolean> | null = null;

  public refresh(): Promise<boolean> {
    this.inFlight ??= this.withCrossTabLock(() => this.doRefresh()).finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async doRefresh(): Promise<boolean> {
    try {
      this.session.start(await firstValueFrom(this.authApi.refresh()));
      return true;
    } catch {
      this.session.clear();
      return false;
    }
  }

  private withCrossTabLock(task: () => Promise<boolean>): Promise<boolean> {
    const locks = globalThis.navigator?.locks;
    return locks ? locks.request(TokenRefresher.LOCK_NAME, task) : task();
  }
}
