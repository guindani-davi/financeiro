import type { Routes } from '@angular/router';
import { refreshOnEnter } from '../../core/state/refresh-on-enter';
import { IAccountsApi } from './data/i.accounts.api';
import { AccountsHttpApi } from './data/implementations/accounts.http-api';
import { AccountsStore } from './state/accounts.store';

export const ACCOUNTS_ROUTES: Routes = [
  {
    path: '',
    providers: [{ provide: IAccountsApi, useClass: AccountsHttpApi }, AccountsStore],
    // A cada tela da área (inclusive entre as filhas): os saldos mudam em Lançamentos.
    canActivate: [refreshOnEnter(AccountsStore)],
    runGuardsAndResolvers: 'always',
    children: [
      {
        path: '',
        title: 'Contas · Financeiro',
        loadComponent: () => import('./pages/account-list/account-list').then((m) => m.AccountList),
      },
      {
        path: 'new',
        title: 'Nova conta · Financeiro',
        loadComponent: () => import('./pages/account-form/account-form').then((m) => m.AccountForm),
      },
      {
        path: 'institutions',
        title: 'Instituições · Financeiro',
        loadComponent: () =>
          import('./pages/institution-list/institution-list').then((m) => m.InstitutionList),
      },
      {
        path: ':accountId/card',
        title: 'Faturas e parcelas · Financeiro',
        loadComponent: () =>
          import('./pages/card-summary/card-summary').then((m) => m.CardSummaryPage),
      },
      {
        path: ':accountId',
        title: 'Conta · Financeiro',
        loadComponent: () => import('./pages/account-form/account-form').then((m) => m.AccountForm),
      },
    ],
  },
];
