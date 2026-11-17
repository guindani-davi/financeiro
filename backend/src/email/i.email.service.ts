import type { SafeUser } from '@financeiro/shared';

export abstract class IEmailService {
  public abstract sendPasswordReset(to: SafeUser, resetUrl: string): Promise<void>;
}
