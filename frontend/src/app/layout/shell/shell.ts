import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthFacade } from '../../core/session/auth.facade';
import { SessionStore } from '../../core/session/session.store';
import { NotificationsStore } from '../../features/notifications/state/notifications.store';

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
          <a
            class="btn-ghost relative"
            routerLink="/notifications"
            [attr.aria-label]="
              notifications.unreadCount() > 0
                ? 'Avisos: ' + notifications.unreadCount() + ' não lidos'
                : 'Avisos'
            "
          >
            <svg
              class="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
              />
            </svg>
            @if (notifications.unreadCount() > 0) {
              <span
                class="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white"
                aria-hidden="true"
                >{{ notifications.unreadCount() > 9 ? '9+' : notifications.unreadCount() }}</span
              >
            }
          </a>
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
  protected readonly notifications = inject(NotificationsStore);

  public constructor() {
    // O sino se atualiza a cada troca de tela (os avisos nascem no job diário).
    void this.notifications.refresh();
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => void this.notifications.refresh());
  }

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
    { path: '/wealth', label: 'Patrimônio', shortLabel: 'Patrim.', exact: false },
    { path: '/reports', label: 'Relatórios', shortLabel: 'Relat.', exact: false },
    {
      path: '/settings',
      label: 'Configurações',
      shortLabel: 'Config.',
      exact: false,
    },
  ];

  protected async logout(): Promise<void> {
    this.notifications.clear();
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
