import { inject } from '@angular/core';
import { type CanMatchFn, Router } from '@angular/router';
import { SessionStore } from './session.store';

/** Áreas logadas: sem sessão, vai para o login. */
export const authGuard: CanMatchFn = () =>
  inject(SessionStore).isAuthenticated() || inject(Router).createUrlTree(['/login']);

/** Telas de entrada: com sessão, vai para o início. */
export const guestGuard: CanMatchFn = () =>
  !inject(SessionStore).isAuthenticated() || inject(Router).createUrlTree(['/']);
