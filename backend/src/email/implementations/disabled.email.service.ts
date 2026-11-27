import type { SafeUser } from '@financeiro/shared';
import { Injectable, Logger } from '@nestjs/common';
import { IEmailService } from '../i.email.service.js';

/**
 * Produção sem domínio de e-mail: nada é enviado. O link NÃO vai para o log,
 * porque em produção isso permitiria a quem lê os logs trocar a senha de alguém.
 */
@Injectable()
export class DisabledEmailService extends IEmailService {
  private readonly logger = new Logger('E-mail');

  public sendPasswordReset(to: SafeUser): Promise<void> {
    this.logger.warn(`E-mail desativado: redefinição de senha de ${to.id} não foi enviada.`);
    return Promise.resolve();
  }

  public sendNotificationDigest(to: SafeUser): Promise<void> {
    this.logger.warn(`E-mail desativado: resumo de avisos de ${to.id} não foi enviado.`);
    return Promise.resolve();
  }
}
