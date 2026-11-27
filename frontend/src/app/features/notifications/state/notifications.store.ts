import { computed, inject, Injectable, signal } from '@angular/core';
import type { AppNotification } from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { NotificationsApi } from '../data/notifications.api';

/**
 * Avisos de quem está logado: o sino do topo e a central. Recarrega a cada navegação (a casca
 * chama `refresh`); o job diário é quem cria os avisos.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsStore {
  private readonly api = inject(NotificationsApi);
  private readonly state = signal<{ items: AppNotification[]; unreadCount: number } | null>(null);

  public readonly items = computed(() => this.state()?.items ?? []);
  public readonly unreadCount = computed(() => this.state()?.unreadCount ?? 0);
  public readonly loaded = computed(() => this.state() !== null);

  public async refresh(): Promise<void> {
    try {
      this.state.set(await firstValueFrom(this.api.list()));
    } catch {
      // O sino é secundário: um erro aqui não atrapalha a tela.
    }
  }

  public async markRead(notification: AppNotification): Promise<void> {
    if (notification.readAt !== null) return;
    await firstValueFrom(this.api.markRead(notification.id));
    await this.refresh();
  }

  public async markAllRead(): Promise<void> {
    await firstValueFrom(this.api.markAllRead());
    await this.refresh();
  }

  public clear(): void {
    this.state.set(null);
  }
}
