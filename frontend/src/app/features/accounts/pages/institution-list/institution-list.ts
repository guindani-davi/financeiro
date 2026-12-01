import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DomainExceptionCode, type Institution } from '@financeiro/shared';
import { LucideChevronLeft } from '@lucide/angular';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { AccountsStore } from '../../state/accounts.store';

/** Lista de instituições: criar, renomear, arquivar e reativar. */
@Component({
  selector: 'app-institution-list',
  imports: [LucideChevronLeft, RouterLink],
  template: `
    <a
      class="link link-hover link-primary text-sm inline-flex items-center gap-1"
      routerLink="/accounts"
      ><svg lucideChevronLeft class="-ml-1"></svg>Contas</a
    >
    <h1 class="mt-2 text-xl font-semibold">Instituições</h1>

    <form class="mt-4 flex gap-2" (submit)="$event.preventDefault(); add()">
      <input
        class="input w-full"
        type="text"
        maxlength="60"
        placeholder="Nova instituição"
        aria-label="Nome da nova instituição"
        [value]="newName()"
        (input)="newName.set($any($event.target).value)"
      />
      <button class="btn btn-primary shrink-0" type="submit" [disabled]="busy()">Adicionar</button>
    </form>

    @if (error(); as message) {
      <p class="alert alert-error alert-soft mt-4" role="alert">{{ message }}</p>
    }

    <ul class="card bg-base-100 border border-base-300 mt-4 divide-y divide-base-300">
      @for (institution of store.institutions(); track institution.id) {
        <li class="flex items-center gap-2 px-4 py-2" [class.opacity-60]="!institution.isActive()">
          @if (editingId() === institution.id) {
            <input
              class="input w-full"
              type="text"
              maxlength="60"
              aria-label="Novo nome"
              [value]="editName()"
              (input)="editName.set($any($event.target).value)"
              (keydown.enter)="rename(institution)"
              (keydown.escape)="editingId.set(null)"
            />
            <button class="btn btn-ghost btn-sm" type="button" (click)="rename(institution)">
              Salvar
            </button>
            <button class="btn btn-ghost btn-sm" type="button" (click)="editingId.set(null)">
              Cancelar
            </button>
          } @else {
            <span class="flex-1">
              {{ institution.name }}
              @if (!institution.isActive()) {
                <span class="text-xs text-muted">(arquivada)</span>
              }
            </span>
            <button class="btn btn-ghost btn-sm" type="button" (click)="startEdit(institution)">
              Renomear
            </button>
            <button
              class="btn btn-ghost btn-sm"
              type="button"
              [disabled]="busy()"
              (click)="setArchived(institution, institution.isActive())"
            >
              {{ institution.isActive() ? 'Arquivar' : 'Reativar' }}
            </button>
          }
        </li>
      } @empty {
        <li class="px-4 py-3 text-sm text-muted">Carregando…</li>
      }
    </ul>
    <p class="mt-2 text-xs text-muted">
      Arquivar só esconde a instituição na hora de cadastrar contas; as contas existentes continuam.
    </p>
  `,
})
export class InstitutionList {
  protected readonly store = inject(AccountsStore);
  protected readonly newName = signal('');
  protected readonly editingId = signal<string | null>(null);
  protected readonly editName = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected add(): Promise<void> {
    const name = this.newName().trim();
    if (!name) return Promise.resolve();
    return this.run(async () => {
      await this.store.createInstitution(name);
      this.newName.set('');
    });
  }

  protected startEdit(institution: Institution): void {
    this.editName.set(institution.name);
    this.editingId.set(institution.id);
  }

  protected rename(institution: Institution): Promise<void> {
    const name = this.editName().trim();
    if (!name) return Promise.resolve();
    return this.run(async () => {
      await this.store.renameInstitution(institution, name);
      this.editingId.set(null);
    });
  }

  protected setArchived(institution: Institution, archived: boolean): Promise<void> {
    return this.run(() => this.store.setInstitutionArchived(institution, archived));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        this.store.reload();
      }
    } finally {
      this.busy.set(false);
    }
  }
}
