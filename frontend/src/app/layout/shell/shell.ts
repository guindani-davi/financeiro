import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthFacade } from '../../core/session/auth.facade';
import { SessionStore } from '../../core/session/session.store';

/** Casca da área logada. A navegação inferior (celular) e lateral (desktop) entram com as telas. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet],
  template: `
    <header
      class="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div class="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <span class="text-lg font-bold tracking-tight text-brand-700 dark:text-brand-500">
          Financeiro
        </span>
        <div class="flex items-center gap-2">
          <span class="hidden text-sm text-slate-500 sm:inline">{{ user()?.name }}</span>
          <button class="btn-ghost" type="button" (click)="logout()">Sair</button>
        </div>
      </div>
    </header>
    <main class="mx-auto max-w-5xl px-4 py-6">
      <router-outlet />
    </main>
  `,
})
export class Shell {
  private readonly auth = inject(AuthFacade);
  private readonly router = inject(Router);

  protected readonly user = inject(SessionStore).currentUser;

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
