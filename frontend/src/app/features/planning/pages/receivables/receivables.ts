import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { PlanningNav } from '../../../../layout/planning-nav/planning-nav';
import { ReceivablesStore } from '../../state/receivables.store';

/** Planejamento › A receber (UC-44): quanto cada pessoa deve ao casal. */
@Component({
  selector: 'app-receivables',
  imports: [PlanningNav, RouterLink, MoneyPipe],
  templateUrl: './receivables.html',
})
export class ReceivablesPage {
  protected readonly store = inject(ReceivablesStore);
  protected readonly errorMessageOf = errorMessageOf;

  protected abs(cents: number): number {
    return Math.abs(cents);
  }
}
