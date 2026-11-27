import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { DomainExceptionCode, type Person } from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { SettingsNav } from '../../../../layout/settings-nav/settings-nav';
import { PeopleApi } from '../../data/people.api';

interface Draft {
  /** `null` = pessoa nova. */
  readonly id: string | null;
  readonly name: string;
  readonly document: string;
  readonly pixKey: string;
  readonly notes: string;
}

const EMPTY: Draft = { id: null, name: '', document: '', pixKey: '', notes: '' };

/** Configurações › Pessoas (UC-40): com quem o casal divide gastos. */
@Component({
  selector: 'app-people-settings',
  imports: [SettingsNav],
  templateUrl: './people-settings.html',
})
export class PeopleSettings implements OnInit {
  private readonly api = inject(PeopleApi);
  protected readonly people = signal<Person[]>([]);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly active = computed(() => this.people().filter((person) => !person.archived));
  protected readonly archived = computed(() => this.people().filter((person) => person.archived));

  public async ngOnInit(): Promise<void> {
    await this.reload();
  }

  protected startNew(): void {
    this.error.set(null);
    this.draft.set({ ...EMPTY });
  }

  protected edit(person: Person): void {
    this.error.set(null);
    this.draft.set({
      id: person.id,
      name: person.name,
      document: person.document ?? '',
      pixKey: person.pixKey ?? '',
      notes: person.notes ?? '',
    });
  }

  protected change(changes: Partial<Draft>): void {
    const current = this.draft();
    if (current) this.draft.set({ ...current, ...changes });
  }

  protected save(): Promise<void> {
    const draft = this.draft();
    if (!draft) return Promise.resolve();
    if (!draft.name.trim()) {
      this.error.set('Dê um nome à pessoa.');
      return Promise.resolve();
    }
    const body = {
      name: draft.name.trim(),
      document: draft.document.trim() || null,
      pixKey: draft.pixKey.trim() || null,
      notes: draft.notes.trim() || null,
    };
    return this.run(async () => {
      if (draft.id) {
        const current = this.people().find((person) => person.id === draft.id)!;
        await firstValueFrom(this.api.update(draft.id, { ...body, updatedAt: current.updatedAt }));
      } else {
        await firstValueFrom(this.api.create(body));
      }
      this.draft.set(null);
    });
  }

  protected setArchived(person: Person, archived: boolean): Promise<void> {
    return this.run(async () => {
      await firstValueFrom(
        this.api.update(person.id, {
          name: person.name,
          document: person.document,
          pixKey: person.pixKey,
          notes: person.notes,
          archived,
          updatedAt: person.updatedAt,
        }),
      );
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      await this.reload();
    } catch (error) {
      this.error.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        await this.reload();
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async reload(): Promise<void> {
    try {
      this.people.set(await firstValueFrom(this.api.list()));
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }
}
