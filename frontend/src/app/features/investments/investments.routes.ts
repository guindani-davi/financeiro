import type { Routes } from '@angular/router';

export const INVESTMENTS_ROUTES: Routes = [
  {
    path: '',
    title: 'Investimentos · Financeiro',
    loadComponent: () =>
      import('./pages/investments-overview/investments-overview').then(
        (m) => m.InvestmentsOverviewPage,
      ),
  },
  {
    path: ':accountId',
    title: 'Caixinha · Financeiro',
    loadComponent: () =>
      import('./pages/investment-account/investment-account').then((m) => m.InvestmentAccountPage),
  },
];
