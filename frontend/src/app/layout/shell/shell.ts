import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthFacade } from '../../core/session/auth.facade';
import { SessionStore } from '../../core/session/session.store';

/**
 * Casca da área logada. Desktop: navegação no cabeçalho. Celular: barra inferior fixa, com
 * os destinos ao alcance do polegar (doc 03, seção 7).
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header
      class="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div class="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <div class="flex items-center gap-4">
          <a
            class="text-lg font-bold tracking-tight text-brand-700 dark:text-brand-500"
            routerLink="/"
          >
            Financeiro
          </a>
          <nav class="hidden items-center gap-1 sm:flex" aria-label="Principal">
            @for (item of navigation; track item.path) {
              <a
                class="btn-ghost"
                [routerLink]="item.path"
                routerLinkActive="bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white"
                [routerLinkActiveOptions]="{ exact: item.exact }"
                >{{ item.label }}</a
              >
            }
          </nav>
        </div>
        <div class="flex items-center gap-2">
          <span class="hidden text-sm text-slate-500 sm:inline">{{ user()?.name }}</span>
          <button class="btn-ghost" type="button" (click)="logout()">Sair</button>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-5xl px-4 pt-6 pb-24 sm:pb-6">
      <router-outlet />
    </main>

    <nav
      class="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden dark:border-slate-800 dark:bg-slate-900/95"
      aria-label="Principal"
    >
      @for (item of navigation; track item.path) {
        <a
          class="flex items-center justify-center py-3.5 text-sm font-medium text-slate-500 dark:text-slate-400"
          [routerLink]="item.path"
          routerLinkActive="text-brand-700 dark:text-brand-500"
          [routerLinkActiveOptions]="{ exact: item.exact }"
        >
          {{ item.shortLabel }}
        </a>
      }
    </nav>
  `,
})
export class Shell {
  private readonly auth = inject(AuthFacade);
  private readonly router = inject(Router);

  protected readonly user = inject(SessionStore).currentUser;
  protected readonly navigation = [
    { path: '/', label: 'Início', shortLabel: 'Início', exact: true },
    {
      path: '/transactions',
      label: 'Lançamentos',
      shortLabel: 'Lançamentos',
      exact: false,
    },
    { path: '/accounts', label: 'Contas', shortLabel: 'Contas', exact: false },
    { path: '/planning', label: 'Planejamento', shortLabel: 'Plano', exact: false },
    {
      path: '/settings',
      label: 'Configurações',
      shortLabel: 'Config.',
      exact: false,
    },
  ];

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
