import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Abas de Patrimônio (fase 5). */
@Component({
  selector: 'app-wealth-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav
      class="mb-4 flex gap-1 border-b border-slate-200 dark:border-slate-800"
      aria-label="Patrimônio"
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
export class WealthNav {
  protected readonly items = [
    { path: '/wealth/investments', label: 'Investimentos' },
    { path: '/wealth/reserves', label: 'Reservas' },
    { path: '/wealth/financing', label: 'Financiamento' },
  ];
}
