import type { Routes } from '@angular/router';
import { authGuard } from './core/session/auth.guards';
import { AUTH_ROUTES } from './features/auth/auth.routes';

export const routes: Routes = [
  ...AUTH_ROUTES,
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () => import('./layout/shell/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      {
        path: 'accounts',
        loadChildren: () =>
          import('./features/accounts/accounts.routes').then((m) => m.ACCOUNTS_ROUTES),
      },
      {
        path: 'transactions',
        loadChildren: () =>
          import('./features/transactions/transactions.routes').then((m) => m.TRANSACTIONS_ROUTES),
      },
      {
        path: 'planning',
        loadChildren: () =>
          import('./features/planning/planning.routes').then((m) => m.PLANNING_ROUTES),
      },
      { path: 'wealth', pathMatch: 'full', redirectTo: 'wealth/investments' },
      {
        path: 'wealth/investments',
        loadChildren: () =>
          import('./features/investments/investments.routes').then((m) => m.INVESTMENTS_ROUTES),
      },
      {
        path: 'wealth/reserves',
        loadChildren: () =>
          import('./features/reserves/reserves.routes').then((m) => m.RESERVES_ROUTES),
      },
      {
        path: 'wealth/financing',
        title: 'Financiamento · Financeiro',
        loadComponent: () =>
          import('./features/financing/pages/financing-page/financing-page').then(
            (m) => m.FinancingPage,
          ),
      },
      {
        path: 'reports',
        title: 'Relatórios · Financeiro',
        loadComponent: () =>
          import('./features/reports/pages/reports-page/reports-page').then((m) => m.ReportsPage),
      },
      {
        path: 'notifications',
        title: 'Avisos · Financeiro',
        loadComponent: () =>
          import('./features/notifications/pages/notification-center/notification-center').then(
            (m) => m.NotificationCenter,
          ),
      },
      { path: 'settings', pathMatch: 'full', redirectTo: 'settings/categories' },
      {
        path: 'settings/people',
        title: 'Pessoas · Financeiro',
        loadComponent: () =>
          import('./features/people/pages/people-settings/people-settings').then(
            (m) => m.PeopleSettings,
          ),
      },
      {
        path: 'settings/notifications',
        title: 'Avisos · Financeiro',
        loadComponent: () =>
          import('./features/notifications/pages/notification-preferences/notification-preferences').then(
            (m) => m.NotificationPreferences,
          ),
      },
      {
        path: 'settings/appearance',
        title: 'Aparência · Financeiro',
        loadComponent: () =>
          import('./features/appearance/pages/appearance-settings/appearance-settings').then(
            (m) => m.AppearanceSettings,
          ),
      },
      {
        path: 'settings/cards',
        title: 'Cartões · Financeiro',
        loadComponent: () =>
          import('./features/card-settings/pages/card-settings/card-settings').then(
            (m) => m.CardSettings,
          ),
      },
      {
        path: 'settings/categories',
        loadChildren: () =>
          import('./features/categories/categories.routes').then((m) => m.CATEGORIES_ROUTES),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
