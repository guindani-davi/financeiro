import type { SafeUser } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../common/config/environment-variables.js';
import { IEmailService } from '../i.email.service.js';
import {
  type DigestItem,
  notificationDigestMessage,
} from '../messages/notification-digest.message.js';
import { type EmailMessage, passwordResetMessage } from '../messages/password-reset.message.js';

/**
 * Envio pela API HTTP do Mailgun (sem SDK: um POST de formulário basta).
 * Funciona com o domínio sandbox, que só entrega para os "destinatários autorizados"
 * cadastrados no painel do Mailgun — hoje, os dois usuários do app.
 */
@Injectable()
export class MailgunEmailService extends IEmailService {
  private readonly endpoint: string;
  private readonly authorization: string;
  private readonly from: string;

  public constructor(config: ConfigService<EnvironmentVariables, true>) {
    super();
    const baseUrl = config.getOrThrow('MAILGUN_API_URL', { infer: true }).replace(/\/+$/, '');
    const domain = config.getOrThrow('MAILGUN_DOMAIN', { infer: true });
    const apiKey = config.getOrThrow('MAILGUN_API_KEY', { infer: true });
    this.endpoint = `${baseUrl}/v3/${encodeURIComponent(domain)}/messages`;
    this.authorization = `Basic ${Buffer.from(`api:${apiKey}`).toString('base64')}`;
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

  private async send(to: SafeUser, { subject, text }: EmailMessage): Promise<void> {
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: { Authorization: this.authorization },
      body: new URLSearchParams({ from: this.from, to: to.email, subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      // A resposta do Mailgun não traz segredos e explica a causa
      // (ex.: destinatário não autorizado no sandbox).
      const detail = (await response.text()).slice(0, 300);
      throw new Error(`Falha no envio pelo Mailgun (HTTP ${response.status}): ${detail}`);
    }
  }
}
