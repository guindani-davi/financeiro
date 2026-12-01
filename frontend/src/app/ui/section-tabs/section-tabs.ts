import { Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

export interface SectionTab {
  readonly path: string;
  readonly label: string;
}

/** Abas de uma seção (Planejamento, Patrimônio, Configurações), sobre o conteúdo da página. */
@Component({
  selector: 'app-section-tabs',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="tabs tabs-border mb-6 flex-nowrap overflow-x-auto" [attr.aria-label]="label()">
      @for (item of items(); track item.path) {
        <a
          class="tab shrink-0"
          [routerLink]="item.path"
          routerLinkActive="tab-active"
          ariaCurrentWhenActive="page"
          >{{ item.label }}</a
        >
      }
    </nav>
  `,
})
export class SectionTabs {
  public readonly label = input.required<string>();
  public readonly items = input.required<readonly SectionTab[]>();
}
