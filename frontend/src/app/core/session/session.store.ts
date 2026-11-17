import { computed, Service, signal } from '@angular/core';
import type { SafeUser } from '@financeiro/shared';
import type { Session } from './session';

/** Estado da sessão. O access token fica só na memória: some ao recarregar a página. */
@Service()
export class SessionStore {
  private readonly session = signal<Session | null>(null);

  public readonly currentUser = computed<SafeUser | null>(() => this.session()?.user ?? null);
  public readonly isAuthenticated = computed(() => this.session() !== null);

  public accessToken(): string | null {
    return this.session()?.accessToken ?? null;
  }

  public start(session: Session): void {
    this.session.set(session);
  }

  public clear(): void {
    this.session.set(null);
  }
}
