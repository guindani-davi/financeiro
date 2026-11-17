import { Component, input } from '@angular/core';

/** Moldura das telas de entrada: nome do app, título e o conteúdo num cartão. */
@Component({
  selector: 'app-auth-layout',
  template: `
    <main class="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4 py-10">
      <p
        class="mb-6 text-center text-2xl font-bold tracking-tight text-brand-700 dark:text-brand-500"
      >
        Financeiro
      </p>
      <section
        class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <h1 class="mb-5 text-lg font-semibold">{{ title() }}</h1>
        <ng-content />
      </section>
    </main>
  `,
})
export class AuthLayout {
  public readonly title = input.required<string>();
}
