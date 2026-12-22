import { Component } from '@angular/core';
import { type SectionTab, SectionTabs } from '../../ui/section-tabs/section-tabs';

/** Abas de Configurações. */
@Component({
  selector: 'app-settings-nav',
  imports: [SectionTabs],
  template: `<app-section-tabs label="Configurações" [items]="items" />`,
})
export class SettingsNav {
  protected readonly items: readonly SectionTab[] = [
    { path: '/settings/categories', label: 'Categorias' },
    { path: '/settings/people', label: 'Pessoas' },
    { path: '/settings/cards', label: 'Cartões' },
    { path: '/settings/notifications', label: 'Avisos' },
    { path: '/settings/appearance', label: 'Aparência' },
  ];
}
