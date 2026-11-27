import type { SafeUser } from '@financeiro/shared';
import { Injectable, Logger } from '@nestjs/common';
import { IEmailService } from '../i.email.service.js';
import type { DigestItem } from '../messages/notification-digest.message.js';

/** Desenvolvimento e testes: não envia nada, só mostra o link no log. Proibido em produção. */
@Injectable()
export class LogEmailService extends IEmailService {
  private readonly logger = new Logger('E-mail');

  public sendPasswordReset(to: SafeUser, resetUrl: string): Promise<void> {
    this.logger.log(`Redefinição de senha para ${to.email}: ${resetUrl}`);
    return Promise.resolve();
  }

  public sendNotificationDigest(to: SafeUser, items: readonly DigestItem[]): Promise<void> {
    this.logger.log(
      `Resumo de avisos para ${to.email}: ${items.map((item) => item.title).join(' | ')}`,
    );
    return Promise.resolve();
  }
}
