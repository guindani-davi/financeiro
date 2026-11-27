import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Abas de Configurações (Categorias, Open Finance). */
@Component({
  selector: 'app-settings-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav
      class="mb-4 flex gap-1 border-b border-slate-200 dark:border-slate-800"
      aria-label="Configurações"
    >
      @for (item of items; track item.path) {
        <a
          class="-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium text-slate-500 dark:text-slate-400"
          [routerLink]="item.path"
          routerLinkActive="border-brand-600! text-brand-700 dark:text-brand-500"
          ariaCurrentWhenActive="page"
          >{{ item.label }}</a
        >
      }
    </nav>
  `,
})
export class SettingsNav {
  protected readonly items = [
    { path: '/settings/categories', label: 'Categorias' },
    { path: '/settings/rules', label: 'Regras' },
    { path: '/settings/people', label: 'Pessoas' },
    { path: '/settings/open-finance', label: 'Open Finance' },
    { path: '/settings/notifications', label: 'Avisos' },
  ];
}
