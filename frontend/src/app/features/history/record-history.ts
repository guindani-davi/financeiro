import { Component, inject, Injectable, input, signal } from '@angular/core';
import { HistoryAction, type HistoryEvent, type HistoryKind } from '@financeiro/shared';
import { firstValueFrom, type Observable } from 'rxjs';
import { ApiClient } from '../../core/http/api-client';
import { errorMessageOf } from '../../core/http/api-error';

/** Rota /api/history (UC-63). */
@Injectable({ providedIn: 'root' })
export class HistoryApi {
  private readonly api = inject(ApiClient);

  public history(kind: HistoryKind, id: string): Observable<HistoryEvent[]> {
    return this.api.get<HistoryEvent[]>(`/history/${kind}/${id}`);
  }
}

const ACTION_LABELS: Readonly<Record<HistoryAction, string>> = {
  [HistoryAction.CREATED]: 'criou',
  [HistoryAction.UPDATED]: 'alterou',
  [HistoryAction.DELETED]: 'excluiu',
  [HistoryAction.RESTORED]: 'reativou',
};

const WHEN = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/**
 * "Histórico" de um registro (UC-63): quem criou, alterou ou excluiu, quando e o que mudou.
 * Carrega só quando a pessoa abre.
 */
@Component({
  selector: 'app-record-history',
  template: `
    <section class="mt-6 max-w-3xl" aria-label="Histórico">
      <button
        class="btn btn-ghost btn-sm"
        type="button"
        [attr.aria-expanded]="open()"
        (click)="toggle()"
      >
        {{ open() ? 'Esconder o histórico' : 'Histórico' }}
      </button>
      @if (open()) {
        @if (error(); as message) {
          <p class="alert alert-error alert-soft mt-2" role="alert">{{ message }}</p>
        } @else if (events(); as list) {
          <ol class="card bg-base-100 border border-base-300 mt-2 divide-y divide-base-300 text-sm">
            @for (event of list; track $index) {
              <li class="px-5 py-3">
                <p>
                  <span class="text-muted">{{ when(event.occurredAt) }}</span> ·
                  <strong>{{ event.userName ?? 'Sistema' }}</strong>
                  {{ actionLabels[event.action] }}
                </p>
                @if (event.changes.length > 0) {
                  <ul class="mt-1 grid gap-0.5">
                    @for (change of event.changes; track $index) {
                      <li>
                        <span class="text-muted">{{ change.subject }}: </span>
                        @if (change.before !== null && change.after !== null) {
                          {{ change.before }} → {{ change.after }}
                        } @else if (change.after !== null) {
                          {{ change.after }}
                        } @else {
                          <span class="line-through">{{ change.before }}</span> (removido)
                        }
                      </li>
                    }
                  </ul>
                }
              </li>
            } @empty {
              <li class="px-5 py-3 text-muted">Nada registrado ainda</li>
            }
          </ol>
        } @else {
          <div class="skeleton mt-2 h-24 w-full" aria-busy="true" aria-label="Carregando"></div>
        }
      }
    </section>
  `,
})
export class RecordHistory {
  private readonly api = inject(HistoryApi);
  public readonly kind = input.required<HistoryKind>();
  public readonly recordId = input.required<string>();

  protected readonly actionLabels = ACTION_LABELS;
  protected readonly open = signal(false);
  protected readonly events = signal<HistoryEvent[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected when(iso: string): string {
    return WHEN.format(new Date(iso));
  }

  protected async toggle(): Promise<void> {
    this.open.set(!this.open());
    if (!this.open()) return;
    this.events.set(null);
    this.error.set(null);
    try {
      this.events.set(await firstValueFrom(this.api.history(this.kind(), this.recordId())));
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }
}
