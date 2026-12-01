import type { Routes } from '@angular/router';
import { refreshOnEnter } from '../../core/state/refresh-on-enter';
import { ITransactionsApi } from './data/i.transactions.api';
import { TransactionsHttpApi } from './data/implementations/transactions.http-api';
import { TransactionsStore } from './state/transactions.store';

export const TRANSACTIONS_ROUTES: Routes = [
  {
    path: '',
    providers: [{ provide: ITransactionsApi, useClass: TransactionsHttpApi }, TransactionsStore],
    // A cada tela da área: contas, categorias e pessoas mudam em outras telas.
    canActivate: [refreshOnEnter(TransactionsStore)],
    runGuardsAndResolvers: 'always',
    children: [
      {
        path: '',
        title: 'Lançamentos · Financeiro',
        loadComponent: () =>
          import('./pages/transaction-list/transaction-list').then((m) => m.TransactionList),
      },
      {
        path: 'new',
        title: 'Novo lançamento · Financeiro',
        loadComponent: () =>
          import('./pages/transaction-form/transaction-form').then((m) => m.TransactionForm),
      },
      {
        path: 'quick',
        title: 'Lançamento rápido · Financeiro',
        loadComponent: () => import('./pages/quick-entry/quick-entry').then((m) => m.QuickEntry),
      },
      {
        path: ':transactionId/refund',
        title: 'Distribuir reembolso · Financeiro',
        loadComponent: () => import('./pages/refund-links/refund-links').then((m) => m.RefundLinks),
      },
      {
        path: 'transfers/new',
        title: 'Nova transferência · Financeiro',
        loadComponent: () =>
          import('./pages/transfer-form/transfer-form').then((m) => m.TransferForm),
      },
      {
        path: 'transfers/:transferId',
        title: 'Transferência · Financeiro',
        loadComponent: () =>
          import('./pages/transfer-form/transfer-form').then((m) => m.TransferForm),
      },
      {
        path: ':transactionId',
        title: 'Lançamento · Financeiro',
        loadComponent: () =>
          import('./pages/transaction-form/transaction-form').then((m) => m.TransactionForm),
      },
    ],
  },
];
