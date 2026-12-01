import type { Routes } from '@angular/router';
import { refreshOnEnter } from '../../core/state/refresh-on-enter';
import { IDashboardApi } from './data/i.dashboard.api';
import { DashboardHttpApi } from './data/implementations/dashboard.http-api';
import { DashboardStore } from './state/dashboard.store';

export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    title: 'Início · Financeiro',
    providers: [{ provide: IDashboardApi, useClass: DashboardHttpApi }, DashboardStore],
    canActivate: [refreshOnEnter(DashboardStore)],
    loadComponent: () =>
      import('./pages/month-dashboard/month-dashboard').then((m) => m.MonthDashboardPage),
  },
];
