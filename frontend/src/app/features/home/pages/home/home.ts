import { Component, inject } from '@angular/core';
import { ReferenceMonth } from '@financeiro/shared';
import { SessionStore } from '../../../../core/session/session.store';

/** Início provisório da fase 0. O painel do mês substitui esta tela na fase 1. */
@Component({
  selector: 'app-home',
  template: `
    <h1 class="text-xl font-semibold">Olá, {{ user()?.name }}</h1>
    <p class="mt-1 text-sm text-slate-500">{{ currentMonth }}</p>
    <p
      class="mt-6 rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500 dark:border-slate-700"
    >
      O painel do mês chega na próxima fase.
    </p>
  `,
})
export class Home {
  protected readonly user = inject(SessionStore).currentUser;
  protected readonly currentMonth = ReferenceMonth.fromInstant(new Date()).format();
}
