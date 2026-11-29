import type { Routes } from '@angular/router';
import { ITransactionsApi } from './data/i.transactions.api';
import { TransactionsHttpApi } from './data/implementations/transactions.http-api';
import { TransactionsStore } from './state/transactions.store';

export const TRANSACTIONS_ROUTES: Routes = [
  {
    path: '',
    providers: [{ provide: ITransactionsApi, useClass: TransactionsHttpApi }, TransactionsStore],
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
        path: 'inbox',
        title: 'A revisar · Financeiro',
        loadComponent: () => import('./pages/inbox/inbox').then((m) => m.Inbox),
      },
      {
        path: ':transactionId/review',
        title: 'Revisar lançamento · Financeiro',
        loadComponent: () =>
          import('./pages/transaction-review/transaction-review').then((m) => m.TransactionReview),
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
