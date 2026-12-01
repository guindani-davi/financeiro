import { Component, inject, type OnInit, signal } from '@angular/core';
import { type NotificationPreference, NotificationType } from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { errorMessageOf } from '../../../../core/http/api-error';
import { SettingsNav } from '../../../../layout/settings-nav/settings-nav';
import { NotificationsApi } from '../../data/notifications.api';

const LABELS: Record<NotificationType, { title: string; hint: string }> = {
  [NotificationType.COMMITMENT_DUE_SOON]: {
    title: 'Conta da casa a vencer',
    hint: 'Com a antecedência de cada compromisso.',
  },
  [NotificationType.COMMITMENT_OVERDUE]: {
    title: 'Conta da casa atrasada',
    hint: 'Passou do vencimento sem pagamento ligado.',
  },
  [NotificationType.COMMITMENT_INPUT_NEEDED]: {
    title: 'Valor a informar',
    hint: 'Contas "informadas a cada mês" ainda sem valor.',
  },
  [NotificationType.CARD_BILL_DUE_SOON]: {
    title: 'Fatura do cartão a vencer',
    hint: '3 dias antes, enquanto houver valor em aberto.',
  },
  [NotificationType.INVESTMENT_SNAPSHOT_MISSING]: {
    title: 'Saldo da caixinha a registrar',
    hint: 'No último dia do mês, se a caixinha ainda não tem o retrato do mês.',
  },
};

/** Configurações › Avisos: o que chega por e-mail (a central mostra sempre). */
@Component({
  selector: 'app-notification-preferences',
  imports: [SettingsNav],
  template: `
    <app-settings-nav />
    <h1 class="text-xl font-semibold">Avisos</h1>
    <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
      Todo dia de manhã o app gera os avisos e manda um e-mail-resumo só com os tipos marcados. Na
      central (o sino no topo), aparecem todos.
    </p>

    @if (error(); as message) {
      <p class="alert-error mt-4" role="alert">{{ message }}</p>
    }
    @if (saved()) {
      <p class="mt-4 text-sm text-brand-700 dark:text-brand-500" role="status">
        Preferências salvas.
      </p>
    }

    <form class="card mt-4 grid gap-3 p-4" (submit)="$event.preventDefault(); save()">
      @for (preference of preferences(); track preference.type) {
        <label class="flex items-start gap-3">
          <input
            type="checkbox"
            class="mt-1 size-4 accent-brand-600"
            [checked]="preference.email"
            (change)="toggle(preference.type, $any($event.target).checked)"
          />
          <span>
            <span class="block font-medium">{{ labels[preference.type].title }}</span>
            <span class="block text-sm text-slate-500">{{ labels[preference.type].hint }}</span>
          </span>
        </label>
      }
      <div>
        <button class="btn-primary w-auto" type="submit" [disabled]="busy()">Salvar</button>
      </div>
    </form>
  `,
})
export class NotificationPreferences implements OnInit {
  private readonly api = inject(NotificationsApi);
  protected readonly labels = LABELS;
  protected readonly preferences = signal<NotificationPreference[]>([]);
  protected readonly busy = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);

  public async ngOnInit(): Promise<void> {
    try {
      this.preferences.set(await firstValueFrom(this.api.preferences()));
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }

  protected toggle(type: NotificationType, email: boolean): void {
    this.saved.set(false);
    this.preferences.update((list) =>
      list.map((item) => (item.type === type ? { ...item, email } : item)),
    );
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.preferences.set(
        await firstValueFrom(this.api.savePreferences({ preferences: this.preferences() })),
      );
      this.saved.set(true);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}
