import type { SafeUser } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import type { EnvironmentVariables } from '../../common/config/environment-variables.js';
import { IEmailService } from '../i.email.service.js';

@Injectable()
export class ResendEmailService extends IEmailService {
  private readonly resend: Resend;
  private readonly from: string;

  public constructor(config: ConfigService<EnvironmentVariables, true>) {
    super();
    this.resend = new Resend(config.getOrThrow('RESEND_API_KEY', { infer: true }));
    this.from = config.getOrThrow('EMAIL_FROM', { infer: true });
  }

  public async sendPasswordReset(to: SafeUser, resetUrl: string): Promise<void> {
    const { error } = await this.resend.emails.send({
      from: this.from,
      to: to.email,
      subject: 'Redefinição de senha — Financeiro',
      text: [
        `Olá, ${to.name}.`,
        '',
        'Recebemos um pedido para redefinir a sua senha. Abra o link abaixo em até 1 hora:',
        resetUrl,
        '',
        'Se não foi você, ignore este e-mail: a senha atual continua valendo.',
      ].join('\n'),
    });
    if (error) {
      throw new Error(`Falha no envio pelo Resend: ${error.name}`);
    }
  }
}
