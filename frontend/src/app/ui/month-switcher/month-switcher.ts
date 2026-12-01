import { Component, input, output } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';

/** O mês da página com as setas de anterior e próximo. */
@Component({
  selector: 'app-month-switcher',
  imports: [LucideChevronLeft, LucideChevronRight],
  host: { class: 'flex items-center gap-2' },
  template: `
    <div class="join">
      <button
        class="btn btn-ghost btn-sm btn-square join-item"
        type="button"
        aria-label="Mês anterior"
        (click)="shift.emit(-1)"
      >
        <svg lucideChevronLeft></svg>
      </button>
      <button
        class="btn btn-ghost btn-sm btn-square join-item"
        type="button"
        aria-label="Próximo mês"
        (click)="shift.emit(1)"
      >
        <svg lucideChevronRight></svg>
      </button>
    </div>
    <span class="text-secondary-ink first-letter:uppercase">{{ label() }}</span>
  `,
})
export class MonthSwitcher {
  public readonly label = input.required<string>();
  public readonly shift = output<number>();
}
