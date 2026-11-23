import { AccountType } from '@financeiro/shared';

export const ACCOUNT_TYPE_LABELS: Readonly<Record<AccountType, string>> = {
  [AccountType.CHECKING]: 'Conta corrente',
  [AccountType.CREDIT_CARD]: 'Cartão de crédito',
  [AccountType.INVESTMENT]: 'Investimento',
  [AccountType.BENEFIT]: 'Benefício',
  [AccountType.FINANCING]: 'Financiamento',
};

export const ACCOUNT_TYPE_OPTIONS = Object.values(AccountType).map((type) => ({
  value: type,
  label: ACCOUNT_TYPE_LABELS[type],
}));

/** Valor do campo "dono" para a conta do casal (na API, `ownerId: null`). */
export const SHARED_OWNER = 'shared';
