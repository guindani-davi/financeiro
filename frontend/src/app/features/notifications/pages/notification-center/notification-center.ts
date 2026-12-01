import { Component, inject, type OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { AppNotification } from '@financeiro/shared';
import { errorMessageOf } from '../../../../core/http/api-error';
import { NotificationsStore } from '../../state/notifications.store';

/** Central de avisos (UC-38). */
@Component({
  selector: 'app-notification-center',
  imports: [RouterLink],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-xl font-semibold">Avisos</h1>
      <div class="flex gap-2">
        <a class="btn btn-ghost btn-sm" routerLink="/settings/notifications">Preferências</a>
        @if (store.unreadCount() > 0) {
          <button class="btn" type="button" [disabled]="busy()" (click)="markAll()">
            Marcar todos como lidos
          </button>
        }
      </div>
    </div>

    @if (error(); as message) {
      <p class="alert alert-error alert-soft mt-4" role="alert">{{ message }}</p>
    }

    <ul class="mt-4 grid gap-2">
      @for (item of store.items(); track item.id) {
        <li>
          <button
            type="button"
            class="card bg-base-100 border border-base-300 block w-full p-4 text-left"
            [class.opacity-60]="!isOpen(item)"
            (click)="open(item)"
          >
            <span class="flex flex-wrap items-center gap-2">
              @if (isOpen(item)) {
                <span class="size-2 rounded-full bg-primary" aria-label="não lido"></span>
              }
              <span class="font-medium">{{ item.title }}</span>
              @if (item.resolvedAt) {
                <span class="badge badge-ghost badge-sm">resolvido</span>
              }
            </span>
            @if (item.body) {
              <span class="mt-1 block text-sm text-secondary-ink">{{ item.body }}</span>
            }
            <span class="mt-1 block text-xs text-muted">{{ when(item.createdAt) }}</span>
          </button>
        </li>
      } @empty {
        <li
          class="rounded-xl border border-dashed border-base-300 p-6 text-center text-sm text-muted"
        >
          Nenhum aviso. Eles chegam toda manhã: contas da casa a vencer ou atrasadas, faturas a
          vencer e, no fim do mês, o saldo das caixinhas a registrar.
        </li>
      }
    </ul>
  `,
})
export class NotificationCenter implements OnInit {
  protected readonly store = inject(NotificationsStore);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  public ngOnInit(): void {
    void this.store.refresh();
  }

  protected isOpen(item: AppNotification): boolean {
    return item.readAt === null && item.resolvedAt === null;
  }

  protected when(iso: string): string {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }).format(new Date(iso));
  }

  /** Abrir = marcar como lido e ir para o assunto. */
  protected async open(item: AppNotification): Promise<void> {
    try {
      await this.store.markRead(item);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
    await this.router.navigateByUrl(item.link);
  }

  protected async markAll(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.store.markAllRead();
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}
