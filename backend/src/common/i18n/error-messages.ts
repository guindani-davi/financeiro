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
  [DomainExceptionCode.ACCOUNT_ARCHIVED]: () =>
    'Esta conta está arquivada e não recebe lançamentos novos.',
  [DomainExceptionCode.ACCOUNT_HAS_TRANSACTIONS]: () =>
    'Esta conta já tem lançamentos: o dono e o tipo não mudam mais. Arquive-a e crie outra.',
  [DomainExceptionCode.SUBCATEGORY_ARCHIVED]: () =>
    'Uma das subcategorias escolhidas está arquivada.',
  [DomainExceptionCode.SUBCATEGORY_KIND_MISMATCH]: () =>
    'Use subcategorias de despesa em despesas e de receita em receitas.',
  [DomainExceptionCode.SUBCATEGORY_USED_ON_SHARED_ACCOUNT]: () =>
    'Esta subcategoria tem lançamentos em conta do casal e não pode virar privada.',
  [DomainExceptionCode.RECLASSIFY_INVALID]: () =>
    'Só dá para mover lançamentos entre subcategorias ativas do mesmo tipo e com a mesma marcação de privada.',
  [DomainExceptionCode.TRANSACTION_ITEMS_SUM_MISMATCH]: () =>
    'A soma dos itens precisa ser igual ao valor da transação.',
  [DomainExceptionCode.TRANSACTION_ITEMS_NOT_ALLOWED]: () =>
    'Este tipo de transação não tem itens.',
  [DomainExceptionCode.PRIVATE_ITEM_ON_SHARED_ACCOUNT]: () =>
    'Itens de mesada só podem ser lançados em contas com dono, não na do casal.',
  [DomainExceptionCode.TRANSACTION_BEFORE_OPENING_BALANCE]: () =>
    'A data é anterior ao saldo inicial da conta.',
  [DomainExceptionCode.TRANSACTION_WRITE_FORBIDDEN]: () =>
    'Só o dono da conta pode lançar, editar ou excluir transações nela.',
  [DomainExceptionCode.TRANSFER_SAME_ACCOUNT]: () =>
    'Escolha contas diferentes para a origem e o destino.',
  [DomainExceptionCode.TRANSFER_LEGS_INVALID]: () =>
    'As duas pontas da transferência ficaram inconsistentes. Recarregue e tente de novo.',
  [DomainExceptionCode.ATTACHMENT_TYPE_NOT_ALLOWED]: () =>
    'Envie um PDF ou uma imagem (JPG, PNG ou HEIC).',
  [DomainExceptionCode.ATTACHMENT_TOO_LARGE]: () =>
    'O arquivo passa de 4 MB. Reduza a foto ou envie um PDF menor.',
  [DomainExceptionCode.PLUGGY_CREDENTIALS_MISSING]: () =>
    'Cadastre primeiro o Client ID e o Client Secret do Pluggy.',
  [DomainExceptionCode.PLUGGY_CREDENTIALS_INVALID]: () =>
    'O Pluggy recusou o Client ID ou o Client Secret. Confira no painel do Pluggy.',
  [DomainExceptionCode.PLUGGY_ITEM_NOT_FOUND]: () =>
    'Não encontramos esse item na sua aplicação do Pluggy. Copie o itemId de novo no painel (Demo › Itens Conectados).',
  [DomainExceptionCode.PLUGGY_UNAVAILABLE]: () =>
    'O Pluggy não respondeu agora. Tente de novo em alguns minutos.',
  [DomainExceptionCode.ENCRYPTION_NOT_CONFIGURED]: () =>
    'A chave de criptografia do servidor não está configurada.',
  [DomainExceptionCode.IMPORTED_TRANSACTION_LOCKED]: () =>
    'Este lançamento veio do banco: conta, data e valor não mudam e ele não pode ser excluído. Revise o tipo, os itens e a descrição.',
  [DomainExceptionCode.MATCH_NOT_AVAILABLE]: () =>
    'Esta sugestão não está mais disponível: algum dos lançamentos mudou. Recarregue a lista.',
  [DomainExceptionCode.ACCOUNT_LINK_INVALID]: () =>
    'Esse vínculo não é possível: a conta precisa ser sua, estar ativa, ser do mesmo tipo e não estar ligada a outra conta do banco.',
  [DomainExceptionCode.ACCOUNT_LINK_OWNER_MISMATCH]: () =>
    'Só dá para vincular contas suas às suas conexões.',
  [DomainExceptionCode.COMMITMENT_SUBCATEGORY_INVALID]: () =>
    'O compromisso é do casal: escolha uma subcategoria do mesmo tipo (despesa ou receita) e que não seja privada.',
  [DomainExceptionCode.OCCURRENCE_TRANSACTION_INVALID]: () =>
    'Esse lançamento não pode pagar esta conta: ele precisa estar ativo, ser uma saída (ou entrada, numa receita), não ser só de mesada e não estar ligado a outra conta.',
  [DomainExceptionCode.BUDGET_CATEGORY_INVALID]: () =>
    'O orçamento é por categoria de despesa; a da mesada vem do valor das mesadas.',
  [DomainExceptionCode.SPLIT_SHARES_INVALID]: () =>
    'Rateio inválido: só itens de despesa fora da mesada, com pessoas ativas, e as partes não podem passar do valor do item.',
  [DomainExceptionCode.REFUND_LINKS_INVALID]: () =>
    'Vínculos do reembolso inválidos: a soma não pode passar do reembolso, cada parte não recebe mais que o esperado e o estorno não passa da parte do casal no item.',
  [DomainExceptionCode.REFUND_LINKED]: () =>
    'Há reembolso ou baixa ligado a este lançamento. Desvincule o reembolso (ou desfaça a baixa) antes de remover o item, a parte da pessoa ou mudar o tipo.',
  [DomainExceptionCode.REFUND_WRITE_OFF_INVALID]: () =>
    'Baixa inválida: só numa subcategoria de despesa fora da mesada, e recebido mais baixado não pode passar do esperado da parte.',
  [DomainExceptionCode.DATABASE_ERROR]: () =>
    'Não foi possível concluir a operação. Tente de novo.',
  [DomainExceptionCode.INTERNAL_ERROR]: () => 'Ocorreu um erro inesperado. Tente de novo.',
};
