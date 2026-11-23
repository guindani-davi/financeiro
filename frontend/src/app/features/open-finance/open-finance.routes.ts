import type { Routes } from '@angular/router';
import { IAccountsApi } from '../accounts/data/i.accounts.api';
import { AccountsHttpApi } from '../accounts/data/implementations/accounts.http-api';
import { IOpenFinanceApi } from './data/i.open-finance.api';
import { OpenFinanceHttpApi } from './data/implementations/open-finance.http-api';
import { OpenFinanceStore } from './state/open-finance.store';

export const OPEN_FINANCE_ROUTES: Routes = [
  {
    path: '',
    title: 'Open Finance · Financeiro',
    providers: [
      { provide: IOpenFinanceApi, useClass: OpenFinanceHttpApi },
      { provide: IAccountsApi, useClass: AccountsHttpApi },
      OpenFinanceStore,
    ],
    loadComponent: () =>
      import('./pages/open-finance-settings/open-finance-settings').then(
        (m) => m.OpenFinanceSettings,
      ),
  },
];
