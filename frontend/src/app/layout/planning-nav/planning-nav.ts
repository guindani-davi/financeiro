import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Abas de Planejamento (fase 3). */
@Component({
  selector: 'app-planning-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav
      class="mb-4 flex gap-1 border-b border-slate-200 dark:border-slate-800"
      aria-label="Planejamento"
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
export class PlanningNav {
  protected readonly items = [
    { path: '/planning/commitments', label: 'Contas da casa' },
    { path: '/planning/budget', label: 'Orçamento' },
    { path: '/planning/allowance', label: 'Mesada' },
    { path: '/planning/receivables', label: 'A receber' },
  ];
}
