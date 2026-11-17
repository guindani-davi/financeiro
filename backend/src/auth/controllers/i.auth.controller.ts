import type { SessionResponse } from '@financeiro/shared';
import type { Request, Response } from 'express';
import type {
  CompletePasswordResetBodyDTO,
  LoginBodyDTO,
  StartPasswordResetBodyDTO,
} from '../dtos/auth.dtos.js';

export abstract class IAuthController {
  public abstract login(
    body: LoginBodyDTO,
    request: Request,
    response: Response,
  ): Promise<SessionResponse>;

  public abstract refresh(request: Request, response: Response): Promise<SessionResponse>;

  public abstract logout(request: Request, response: Response): Promise<void>;

  public abstract startPasswordReset(body: StartPasswordResetBodyDTO): Promise<void>;

  public abstract completePasswordReset(body: CompletePasswordResetBodyDTO): Promise<void>;
}
