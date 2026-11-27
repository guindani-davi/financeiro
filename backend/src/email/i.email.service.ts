import type { SafeUser } from '@financeiro/shared';
import type { DigestItem } from './messages/notification-digest.message.js';

export abstract class IEmailService {
  public abstract sendPasswordReset(to: SafeUser, resetUrl: string): Promise<void>;

  /** E-mail-resumo dos avisos do dia (UC-38). */
  public abstract sendNotificationDigest(
    to: SafeUser,
    items: readonly DigestItem[],
    appUrl: string,
  ): Promise<void>;
}
