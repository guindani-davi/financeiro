import type { SafeUser } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import type { EnvironmentVariables } from '../../common/config/environment-variables.js';
import { IEmailService } from '../i.email.service.js';
import {
  type DigestItem,
  notificationDigestMessage,
} from '../messages/notification-digest.message.js';
import { type EmailMessage, passwordResetMessage } from '../messages/password-reset.message.js';

@Injectable()
export class ResendEmailService extends IEmailService {
  private readonly resend: Resend;
  private readonly from: string;

  public constructor(config: ConfigService<EnvironmentVariables, true>) {
    super();
    this.resend = new Resend(config.getOrThrow('RESEND_API_KEY', { infer: true }));
    this.from = config.getOrThrow('EMAIL_FROM', { infer: true });
  }

  public sendPasswordReset(to: SafeUser, resetUrl: string): Promise<void> {
    return this.send(to, passwordResetMessage(to, resetUrl));
  }

  public sendNotificationDigest(
    to: SafeUser,
    items: readonly DigestItem[],
    appUrl: string,
  ): Promise<void> {
    return this.send(to, notificationDigestMessage(to, items, appUrl));
  }

  private async send(to: SafeUser, message: EmailMessage): Promise<void> {
    const { error } = await this.resend.emails.send({ from: this.from, to: to.email, ...message });
    if (error) {
      throw new Error(`Falha no envio pelo Resend: ${error.name}`);
    }
  }
}
