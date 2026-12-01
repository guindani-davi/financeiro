import type { Routes } from '@angular/router';
import { refreshOnEnter } from '../../core/state/refresh-on-enter';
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
        canActivate: [refreshOnEnter(CommitmentsStore)],
        title: 'Contas da casa · Financeiro',
        loadComponent: () =>
          import('./pages/commitments-month/commitments-month').then((m) => m.CommitmentsMonth),
      },
      {
        path: 'budget',
        canActivate: [refreshOnEnter(BudgetStore)],
        title: 'Orçamento · Financeiro',
        loadComponent: () =>
          import('./pages/budget-month/budget-month').then((m) => m.BudgetMonthPage),
      },
      {
        path: 'allowance',
        canActivate: [refreshOnEnter(AllowanceStore)],
        title: 'Mesada · Financeiro',
        loadComponent: () =>
          import('./pages/allowance-month/allowance-month').then((m) => m.AllowanceMonthPage),
      },
      {
        path: 'receivables',
        canActivate: [refreshOnEnter(ReceivablesStore)],
        title: 'A receber · Financeiro',
        loadComponent: () =>
          import('./pages/receivables/receivables').then((m) => m.ReceivablesPage),
      },
      {
        path: 'receivables/:personId',
        canActivate: [refreshOnEnter(ReceivablesStore)],
        title: 'A receber · Financeiro',
        loadComponent: () =>
          import('./pages/person-receivable/person-receivable').then((m) => m.PersonReceivablePage),
      },
      {
        path: 'commitments/new',
        canActivate: [refreshOnEnter(CommitmentsStore)],
        title: 'Novo compromisso · Financeiro',
        loadComponent: () =>
          import('./pages/commitment-form/commitment-form').then((m) => m.CommitmentForm),
      },
      {
        path: 'commitments/:commitmentId',
        canActivate: [refreshOnEnter(CommitmentsStore)],
        title: 'Compromisso · Financeiro',
        loadComponent: () =>
          import('./pages/commitment-form/commitment-form').then((m) => m.CommitmentForm),
      },
    ],
  },
];
