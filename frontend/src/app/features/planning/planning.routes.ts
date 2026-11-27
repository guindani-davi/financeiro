import type { Routes } from '@angular/router';
import { IPlanningApi } from './data/i.planning.api';
import { PlanningHttpApi } from './data/implementations/planning.http-api';
import { AllowanceStore } from './state/allowance.store';
import { BudgetStore } from './state/budget.store';
import { CommitmentsStore } from './state/commitments.store';
import { ReceivablesStore } from './state/receivables.store';

export const PLANNING_ROUTES: Routes = [
  {
    path: '',
    providers: [
      { provide: IPlanningApi, useClass: PlanningHttpApi },
      CommitmentsStore,
      BudgetStore,
      AllowanceStore,
      ReceivablesStore,
    ],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'commitments' },
      {
        path: 'commitments',
        title: 'Contas da casa · Financeiro',
        loadComponent: () =>
          import('./pages/commitments-month/commitments-month').then((m) => m.CommitmentsMonth),
      },
      {
        path: 'budget',
        title: 'Orçamento · Financeiro',
        loadComponent: () =>
          import('./pages/budget-month/budget-month').then((m) => m.BudgetMonthPage),
      },
      {
        path: 'allowance',
        title: 'Mesada · Financeiro',
        loadComponent: () =>
          import('./pages/allowance-month/allowance-month').then((m) => m.AllowanceMonthPage),
      },
      {
        path: 'receivables',
        title: 'A receber · Financeiro',
        loadComponent: () =>
          import('./pages/receivables/receivables').then((m) => m.ReceivablesPage),
      },
      {
        path: 'receivables/:personId',
        title: 'A receber · Financeiro',
        loadComponent: () =>
          import('./pages/person-receivable/person-receivable').then((m) => m.PersonReceivablePage),
      },
      {
        path: 'commitments/new',
        title: 'Novo compromisso · Financeiro',
        loadComponent: () =>
          import('./pages/commitment-form/commitment-form').then((m) => m.CommitmentForm),
      },
      {
        path: 'commitments/:commitmentId',
        title: 'Compromisso · Financeiro',
        loadComponent: () =>
          import('./pages/commitment-form/commitment-form').then((m) => m.CommitmentForm),
      },
    ],
  },
];
