import { DomainExceptionCode } from '@financeiro/shared';
import type { MessageArgs } from '../exceptions/domain/domain.exception.js';

type MessageBuilder = (args: MessageArgs) => string;

/** Mensagens exibidas ao usuário, em português. */
export const ERROR_MESSAGES: Readonly<Record<DomainExceptionCode, MessageBuilder>> = {
  [DomainExceptionCode.VALIDATION_FAILED]: () => 'Alguns campos estão inválidos.',
  [DomainExceptionCode.ENTITY_NOT_FOUND]: ({ entity }) =>
    `Não encontramos ${entity ?? 'o registro'}.`,
  [DomainExceptionCode.ENTITY_ALREADY_EXISTS]: ({ entity }) =>
    `Já existe ${entity ?? 'um registro'} com esses dados.`,
  [DomainExceptionCode.CONCURRENT_MODIFICATION]: () =>
    'Este registro foi alterado por outra pessoa. Recarregue e tente de novo.',
  [DomainExceptionCode.ROUTE_NOT_FOUND]: () => 'Rota não encontrada.',
  [DomainExceptionCode.UNAUTHORIZED]: () => 'Sua sessão expirou. Entre novamente.',
  [DomainExceptionCode.FORBIDDEN]: () => 'Você não tem permissão para isso.',
  [DomainExceptionCode.INVALID_CREDENTIALS]: () => 'E-mail ou senha incorretos.',
  [DomainExceptionCode.INVALID_REFRESH_TOKEN]: () => 'Sua sessão expirou. Entre novamente.',
  [DomainExceptionCode.INVALID_PASSWORD_RESET_TOKEN]: () =>
    'Este link de redefinição é inválido ou expirou. Peça um novo.',
  [DomainExceptionCode.TOO_MANY_LOGIN_ATTEMPTS]: () =>
    'Muitas tentativas de login. Aguarde alguns minutos e tente de novo.',
  [DomainExceptionCode.INSTITUTION_ARCHIVED]: () =>
    'Esta instituição está arquivada. Reative-a ou escolha outra.',
  [DomainExceptionCode.ACCOUNT_OWNER_INVALID]: () =>
    'O dono da conta precisa ser um dos usuários ativos (ou o casal).',
  [DomainExceptionCode.CATEGORY_ARCHIVED]: () =>
    'Esta categoria está arquivada. Reative-a antes de mexer nas subcategorias.',
  [DomainExceptionCode.DATABASE_ERROR]: () =>
    'Não foi possível concluir a operação. Tente de novo.',
  [DomainExceptionCode.INTERNAL_ERROR]: () => 'Ocorreu um erro inesperado. Tente de novo.',
};
