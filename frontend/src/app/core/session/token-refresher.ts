import { inject, Service } from '@angular/core';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';
import { ApiError } from '../http/api-error';
import { IAuthApi } from './i.auth.api';
import { SessionStore } from './session.store';

/**
 * Renova a sessão usando o cookie do refresh token.
 * - Na mesma aba: chamadas simultâneas compartilham uma única renovação.
 * - Entre abas: a Web Locks API faz uma aba esperar a outra. Sem isso, duas abas
 *   apresentariam o mesmo refresh token e o back-end trataria o segundo uso como roubo.
 * - Depois de um tempo parado, a conexão pode estar morta e a resposta não chegar: a renovação
 *   tem prazo e é repetida uma vez em falha de rede, prazo ou erro do servidor. O back-end aceita
 *   o token antigo por alguns segundos se a resposta anterior se perdeu.
 */
@Service()
export class TokenRefresher {
  public static readonly LOCK_NAME = 'financeiro-session-refresh';
  /** Prazo de cada tentativa de renovação. */
  public static readonly TIMEOUT_MS = 10_000;
  /** Espera máxima pela trava entre abas (uma aba congelada pode segurá-la). */
  public static readonly LOCK_WAIT_MS = 15_000;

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
    for (let attempt = 1; ; attempt++) {
      try {
        this.session.start(
          await firstValueFrom(this.authApi.refresh().pipe(timeout(TokenRefresher.TIMEOUT_MS))),
        );
        return true;
      } catch (error) {
        if (attempt === 1 && isTransient(error)) continue;
        this.session.clear();
        return false;
      }
    }
  }

  private async withCrossTabLock(task: () => Promise<boolean>): Promise<boolean> {
    const locks = globalThis.navigator?.locks;
    if (!locks) return task();
    if (typeof AbortSignal.timeout !== 'function')
      return locks.request(TokenRefresher.LOCK_NAME, task);
    try {
      return await locks.request(
        TokenRefresher.LOCK_NAME,
        { signal: AbortSignal.timeout(TokenRefresher.LOCK_WAIT_MS) },
        task,
      );
    } catch (error) {
      // A trava não veio a tempo: renova sem ela (o back-end tolera a troca repetida).
      if (
        error instanceof DOMException &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        return task();
      }
      throw error;
    }
  }
}

/** Falha que vale repetir: prazo esgotado, sem rede ou erro do servidor (não um 401/4xx). */
function isTransient(error: unknown): boolean {
  return (
    error instanceof TimeoutError ||
    (error instanceof ApiError && (error.status === 0 || error.status >= 500))
  );
}
