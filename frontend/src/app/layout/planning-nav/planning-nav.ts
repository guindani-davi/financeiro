import { Component } from '@angular/core';
import { type SectionTab, SectionTabs } from '../../ui/section-tabs/section-tabs';

/** Abas de Planejamento. */
@Component({
  selector: 'app-planning-nav',
  imports: [SectionTabs],
  template: `<app-section-tabs label="Planejamento" [items]="items" />`,
})
export class PlanningNav {
  protected readonly items: readonly SectionTab[] = [
    { path: '/planning/commitments', label: 'Contas da casa' },
    { path: '/planning/budget', label: 'Orçamento' },
    { path: '/planning/allowance', label: 'Mesada' },
    { path: '/planning/receivables', label: 'A receber' },
  ];
}
