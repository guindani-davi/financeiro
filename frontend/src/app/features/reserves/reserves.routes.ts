import type { Routes } from '@angular/router';

export const RESERVES_ROUTES: Routes = [
  {
    path: '',
    title: 'Reservas · Financeiro',
    loadComponent: () => import('./pages/reserve-list/reserve-list').then((m) => m.ReserveListPage),
  },
  {
    path: ':reserveId',
    title: 'Reserva · Financeiro',
    loadComponent: () =>
      import('./pages/reserve-detail/reserve-detail').then((m) => m.ReserveDetailPage),
  },
];
