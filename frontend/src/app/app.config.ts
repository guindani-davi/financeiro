import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localePt from '@angular/common/locales/pt';
import {
  type ApplicationConfig,
  DEFAULT_CURRENCY_CODE,
  inject,
  LOCALE_ID,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideLucideConfig } from '@lucide/angular';
import { routes } from './app.routes';
import { ThemeService } from './core/appearance/theme.service';
import { clientHeaderInterceptor } from './core/http/client-header.interceptor';
import { errorInterceptor } from './core/http/error.interceptor';
import { authInterceptor } from './core/session/auth.interceptor';
import { IAuthApi } from './core/session/i.auth.api';
import { AuthHttpApi } from './core/session/implementations/auth.http-api';
import { TokenRefresher } from './core/session/token-refresher';

registerLocaleData(localePt);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // Ordem: o primeiro é o mais externo. O errorInterceptor converte o erro final em ApiError.
    provideHttpClient(
      withInterceptors([errorInterceptor, clientHeaderInterceptor, authInterceptor]),
    ),
    { provide: IAuthApi, useClass: AuthHttpApi },
    // Ao abrir o app, tenta recuperar a sessão pelo cookie (o access token não sobrevive ao reload).
    provideAppInitializer(() => inject(TokenRefresher).refresh()),
    // O tema do aparelho vale desde a tela de login (o script de index.html já aplicou).
    provideAppInitializer(() => void inject(ThemeService)),
    provideLucideConfig({ size: 18, strokeWidth: 1.5 }),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    { provide: DEFAULT_CURRENCY_CODE, useValue: 'BRL' },
  ],
};
