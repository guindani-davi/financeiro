import type { Routes } from '@angular/router';
import { guestGuard } from '../../core/session/auth.guards';

/** Telas de entrada. Com sessão ativa, o guestGuard manda para o início. */
export const AUTH_ROUTES: Routes = [
  {
    path: 'login',
    canMatch: [guestGuard],
    title: 'Entrar · Financeiro',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    path: 'forgot-password',
    canMatch: [guestGuard],
    title: 'Esqueci a senha · Financeiro',
    loadComponent: () =>
      import('./pages/forgot-password/forgot-password').then((m) => m.ForgotPassword),
  },
  {
    // Sem guestGuard: o link do e-mail precisa abrir mesmo com uma sessão ativa.
    path: 'reset-password',
    title: 'Nova senha · Financeiro',
    loadComponent: () =>
      import('./pages/reset-password/reset-password').then((m) => m.ResetPassword),
  },
];
