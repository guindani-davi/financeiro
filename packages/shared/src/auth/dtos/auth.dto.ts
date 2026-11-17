import type { SafeUser } from '../../users/models/safe-user.model.js';

/** Senha em texto puro digitada pelo usuário. Nunca é gravada nem logada. */
export type PlainPassword = string;

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** Cabeçalho exigido nas rotas de autenticação (proteção contra CSRF). */
export const CLIENT_HEADER_NAME = 'X-Requested-With';
export const CLIENT_HEADER_VALUE = 'XMLHttpRequest';

export interface LoginBody {
  email: SafeUser['email'];
  password: PlainPassword;
}

/**
 * Resposta de login e de refresh. O refresh token vai num cookie HttpOnly,
 * nunca no corpo.
 */
export interface SessionResponse {
  accessToken: string;
  accessTokenExpiresAt: string;
  user: SafeUser;
}

export interface StartPasswordResetBody {
  email: SafeUser['email'];
}

export interface CompletePasswordResetBody {
  token: string;
  newPassword: PlainPassword;
}
