import type {
  CompletePasswordResetBody,
  LoginBody,
  StartPasswordResetBody,
} from '@financeiro/shared';
import type { IssuedSession } from '../models/auth-tokens.model.js';

export abstract class IAuthService {
  public abstract login(body: LoginBody, ip: string): Promise<IssuedSession>;

  public abstract refresh(refreshToken: string | null): Promise<IssuedSession>;

  public abstract logout(refreshToken: string | null): Promise<void>;

  public abstract startPasswordReset(body: StartPasswordResetBody): Promise<void>;

  public abstract completePasswordReset(body: CompletePasswordResetBody): Promise<void>;
}
