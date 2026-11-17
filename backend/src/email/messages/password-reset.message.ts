import type { SafeUser } from '@financeiro/shared';

export interface EmailMessage {
  subject: string;
  text: string;
}

/** Texto do e-mail de redefinição de senha, igual para qualquer provedor. */
export function passwordResetMessage(to: SafeUser, resetUrl: string): EmailMessage {
  return {
    subject: 'Redefinição de senha — Financeiro',
    text: [
      `Olá, ${to.name}.`,
      '',
      'Recebemos um pedido para redefinir a sua senha. Abra o link abaixo em até 1 hora:',
      resetUrl,
      '',
      'Se não foi você, ignore este e-mail: a senha atual continua valendo.',
    ].join('\n'),
  };
}
