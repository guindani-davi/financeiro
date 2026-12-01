import { Component } from '@angular/core';
import { type SectionTab, SectionTabs } from '../../ui/section-tabs/section-tabs';

/** Abas de Patrimônio. */
@Component({
  selector: 'app-wealth-nav',
  imports: [SectionTabs],
  template: `<app-section-tabs label="Patrimônio" [items]="items" />`,
})
export class WealthNav {
  protected readonly items: readonly SectionTab[] = [
    { path: '/wealth/investments', label: 'Investimentos' },
    { path: '/wealth/reserves', label: 'Reservas' },
    { path: '/wealth/financing', label: 'Financiamento' },
  ];
}
