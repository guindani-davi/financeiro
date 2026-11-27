import type { SafeUser } from '@financeiro/shared';
import type { EmailMessage } from './password-reset.message.js';

/** Um aviso no e-mail-resumo: título, detalhe e o link do app. */
export interface DigestItem {
  readonly title: string;
  readonly body: string;
  readonly link: string;
}

/** E-mail-resumo do dia (UC-38). Só títulos e links: nada de conteúdo privado (G20). */
export function notificationDigestMessage(
  to: SafeUser,
  items: readonly DigestItem[],
  appUrl: string,
): EmailMessage {
  const base = appUrl.replace(/\/+$/, '');
  return {
    subject:
      items.length === 1
        ? `Financeiro: ${items[0]!.title}`
        : `Financeiro: ${items.length} avisos de hoje`,
    text: [
      `Olá, ${to.name}.`,
      '',
      ...items.flatMap((item) => [
        `• ${item.title}`,
        ...(item.body ? [`  ${item.body}`] : []),
        `  ${base}${item.link}`,
      ]),
      '',
      `Para escolher o que chega por e-mail: ${base}/settings/notifications`,
    ].join('\n'),
  };
}
