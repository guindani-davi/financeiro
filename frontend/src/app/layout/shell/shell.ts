import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideBell,
  LucideCalendarCheck,
  LucideChartColumn,
  LucideEllipsis,
  LucideHouse,
  LucideList,
  LucideLogOut,
  LucidePiggyBank,
  LucideSettings,
  LucideWallet,
} from '@lucide/angular';
import { filter } from 'rxjs';
import { ThemeService } from '../../core/appearance/theme.service';
import { AuthFacade } from '../../core/session/auth.facade';
import { SessionStore } from '../../core/session/session.store';
import { NotificationsStore } from '../../features/notifications/state/notifications.store';

type Icon = 'house' | 'list' | 'wallet' | 'calendar' | 'piggy' | 'chart' | 'settings';

interface Destination {
  readonly path: string;
  readonly label: string;
  readonly icon: Icon;
  readonly exact: boolean;
  /** Fica na barra inferior do celular; os outros vão para "Mais". */
  readonly inDock: boolean;
}

/**
 * Casca da área logada. Computador: barra lateral fixa. Celular: barra inferior com os destinos
 * mais usados e "Mais", que abre a lateral (doc 03, seção 7).
 */
@Component({
  selector: 'app-shell',
  imports: [
    NgTemplateOutlet,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    LucideBell,
    LucideCalendarCheck,
    LucideChartColumn,
    LucideEllipsis,
    LucideHouse,
    LucideList,
    LucideLogOut,
    LucidePiggyBank,
    LucideSettings,
    LucideWallet,
  ],
  template: `
    <ng-template #icon let-name>
      @switch (name) {
        @case ('house') {
          <svg lucideHouse></svg>
        }
        @case ('list') {
          <svg lucideList></svg>
        }
        @case ('wallet') {
          <svg lucideWallet></svg>
        }
        @case ('calendar') {
          <svg lucideCalendarCheck></svg>
        }
        @case ('piggy') {
          <svg lucidePiggyBank></svg>
        }
        @case ('chart') {
          <svg lucideChartColumn></svg>
        }
        @case ('settings') {
          <svg lucideSettings></svg>
        }
      }
    </ng-template>

    <div class="drawer lg:drawer-open">
      <input
        id="shell-drawer"
        type="checkbox"
        class="drawer-toggle"
        aria-label="Abrir o menu"
        [checked]="menuOpen()"
        (change)="menuOpen.set($any($event.target).checked)"
      />

      <div class="drawer-content flex min-h-dvh flex-col">
        <header
          class="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-base-300 bg-base-100 px-4 lg:hidden"
        >
          <a class="text-base font-medium" routerLink="/">Financeiro</a>
          <a
            class="btn btn-ghost btn-sm btn-square relative"
            routerLink="/notifications"
            [attr.aria-label]="bellLabel()"
          >
            <svg lucideBell></svg>
            @if (notifications.unreadCount() > 0) {
              <span
                class="badge badge-error badge-xs absolute -top-1 -right-1"
                aria-hidden="true"
                >{{ unreadText() }}</span
              >
            }
          </a>
        </header>

        <main class="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-6 pb-28 lg:px-8 lg:pt-8 lg:pb-12">
          <router-outlet />
        </main>

        <nav
          class="dock dock-md border-t border-base-300 bg-base-100 lg:hidden"
          aria-label="Principal"
        >
          @for (item of dockItems; track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="dock-active text-primary"
              [routerLinkActiveOptions]="{ exact: item.exact }"
              ariaCurrentWhenActive="page"
            >
              <ng-container *ngTemplateOutlet="icon; context: { $implicit: item.icon }" />
              <span class="dock-label">{{ item.label }}</span>
            </a>
          }
          <button type="button" (click)="menuOpen.set(true)">
            <svg lucideEllipsis></svg>
            <span class="dock-label">Mais</span>
          </button>
        </nav>
      </div>

      <div class="drawer-side z-20">
        <label for="shell-drawer" aria-label="Fechar o menu" class="drawer-overlay"></label>
        <aside class="flex min-h-full w-64 flex-col border-r border-base-300 bg-base-100">
          <a class="flex h-14 items-center px-6 text-base font-medium" routerLink="/">Financeiro</a>

          <ul class="menu w-full gap-1 px-3" aria-label="Principal">
            @for (item of destinations; track item.path) {
              <li>
                <a
                  [routerLink]="item.path"
                  routerLinkActive="menu-active"
                  [routerLinkActiveOptions]="{ exact: item.exact }"
                  ariaCurrentWhenActive="page"
                >
                  <ng-container *ngTemplateOutlet="icon; context: { $implicit: item.icon }" />
                  {{ item.label }}
                </a>
              </li>
            }
          </ul>

          <ul class="menu mt-auto w-full gap-1 border-t border-base-300 px-3 py-3">
            <li>
              <a routerLink="/notifications" routerLinkActive="menu-active">
                <svg lucideBell></svg>
                Avisos
                @if (notifications.unreadCount() > 0) {
                  <span class="badge badge-error badge-sm ml-auto">{{ unreadText() }}</span>
                }
              </a>
            </li>
            <li>
              <button type="button" (click)="logout()">
                <svg lucideLogOut></svg>
                Sair
                <span class="text-muted ml-auto truncate text-xs">{{ user()?.name }}</span>
              </button>
            </li>
          </ul>
        </aside>
      </div>
    </div>
  `,
})
export class Shell {
  private readonly auth = inject(AuthFacade);
  private readonly router = inject(Router);
  protected readonly notifications = inject(NotificationsStore);
  protected readonly user = inject(SessionStore).currentUser;
  protected readonly menuOpen = signal(false);

  protected readonly destinations: readonly Destination[] = [
    { path: '/', label: 'Início', icon: 'house', exact: true, inDock: true },
    { path: '/transactions', label: 'Lançamentos', icon: 'list', exact: false, inDock: true },
    { path: '/planning', label: 'Planejamento', icon: 'calendar', exact: false, inDock: true },
    { path: '/accounts', label: 'Contas', icon: 'wallet', exact: false, inDock: true },
    { path: '/wealth', label: 'Patrimônio', icon: 'piggy', exact: false, inDock: false },
    { path: '/reports', label: 'Relatórios', icon: 'chart', exact: false, inDock: false },
    { path: '/settings', label: 'Configurações', icon: 'settings', exact: false, inDock: false },
  ];
  protected readonly dockItems = this.destinations.filter((item) => item.inDock);

  public constructor() {
    // A aparência da conta chega ao entrar; até lá vale a do aparelho.
    void inject(ThemeService).load();
    // O sino se atualiza a cada troca de tela (os avisos nascem no job diário).
    void this.notifications.refresh();
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.menuOpen.set(false);
        void this.notifications.refresh();
      });
  }

  protected bellLabel(): string {
    const unread = this.notifications.unreadCount();
    return unread > 0 ? `Avisos: ${unread} não lidos` : 'Avisos';
  }

  protected unreadText(): string {
    const unread = this.notifications.unreadCount();
    return unread > 9 ? '9+' : String(unread);
  }

  protected async logout(): Promise<void> {
    this.notifications.clear();
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
