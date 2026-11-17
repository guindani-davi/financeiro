import { Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';

/**
 * Único lugar que lê, grava e apaga o cookie do refresh token.
 * HttpOnly (o JavaScript da página não lê), Secure, SameSite=Strict e restrito a /api/auth.
 */
@Injectable()
export class RefreshTokenCookie {
  public static readonly NAME = 'refresh_token';
  private static readonly OPTIONS: CookieOptions = {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/api/auth',
  };

  public read(request: Request): string | null {
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const value = cookies?.[RefreshTokenCookie.NAME];
    return typeof value === 'string' && value.length > 0 ? value : null;
  }

  public set(response: Response, token: string, expiresAt: Date): void {
    response.cookie(RefreshTokenCookie.NAME, token, {
      ...RefreshTokenCookie.OPTIONS,
      expires: expiresAt,
    });
  }

  public clear(response: Response): void {
    response.clearCookie(RefreshTokenCookie.NAME, RefreshTokenCookie.OPTIONS);
  }
}
