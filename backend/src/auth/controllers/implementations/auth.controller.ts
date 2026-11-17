import type { SessionResponse } from '@financeiro/shared';
import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { RefreshTokenCookie } from '../../cookies/refresh-token.cookie.js';
import { Public } from '../../decorators/public/public.decorator.js';
import {
  CompletePasswordResetBodyDTO,
  LoginBodyDTO,
  StartPasswordResetBodyDTO,
} from '../../dtos/auth.dtos.js';
import { InvalidRefreshTokenException } from '../../exceptions/invalid-refresh-token/invalid-refresh-token.exception.js';
import { ClientHeaderGuard } from '../../guards/client-header/client-header.guard.js';
import type { IssuedSession } from '../../models/auth-tokens.model.js';
import { IAuthService } from '../../services/i.auth.service.js';
import { IAuthController } from '../i.auth.controller.js';

@Public()
@UseGuards(ClientHeaderGuard)
@Controller('auth')
export class AuthController extends IAuthController {
  private readonly authService: IAuthService;
  private readonly refreshTokenCookie: RefreshTokenCookie;

  public constructor(authService: IAuthService, refreshTokenCookie: RefreshTokenCookie) {
    super();
    this.authService = authService;
    this.refreshTokenCookie = refreshTokenCookie;
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  public async login(
    @Body() body: LoginBodyDTO,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionResponse> {
    const session = await this.authService.login(body, request.ip ?? '0.0.0.0');
    return this.respondWithSession(session, response);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  public async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionResponse> {
    try {
      const session = await this.authService.refresh(this.refreshTokenCookie.read(request));
      return this.respondWithSession(session, response);
    } catch (error) {
      if (error instanceof InvalidRefreshTokenException) {
        this.refreshTokenCookie.clear(response);
      }
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  public async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.logout(this.refreshTokenCookie.read(request));
    this.refreshTokenCookie.clear(response);
  }

  @Post('password-reset/start')
  @HttpCode(HttpStatus.NO_CONTENT)
  public startPasswordReset(@Body() body: StartPasswordResetBodyDTO): Promise<void> {
    return this.authService.startPasswordReset(body);
  }

  @Post('password-reset/complete')
  @HttpCode(HttpStatus.NO_CONTENT)
  public completePasswordReset(@Body() body: CompletePasswordResetBodyDTO): Promise<void> {
    return this.authService.completePasswordReset(body);
  }

  private respondWithSession(session: IssuedSession, response: Response): SessionResponse {
    this.refreshTokenCookie.set(response, session.refreshToken, session.refreshTokenExpiresAt);
    return {
      accessToken: session.accessToken,
      accessTokenExpiresAt: session.accessTokenExpiresAt.toISOString(),
      user: session.user,
    };
  }
}
