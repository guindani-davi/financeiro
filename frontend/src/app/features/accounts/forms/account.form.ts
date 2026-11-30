import type { WritableSignal } from '@angular/core';
import { form, maxLength, required, validate } from '@angular/forms/signals';
import {
  type Account,
  ACCOUNT_NICKNAME_MAX_LENGTH,
  AccountType,
  type CreateAccountBody,
} from '@financeiro/shared';
import { SHARED_OWNER } from '../account-labels';

export interface AccountFormModel {
  /** Id do usuário ou `SHARED_OWNER`. */
  owner: string;
  institutionId: string;
  type: AccountType | '';
  nickname: string;
  openingBalanceCents: number | null;
  /** `AAAA-MM-DD` (campo `type="date"`). */
  openingBalanceDate: string;
  /** Cartão: dias do fechamento e do vencimento da fatura (UC-18). */
  closingDay: number | null;
  dueDay: number | null;
}

export function emptyAccountForm(today: string): AccountFormModel {
  return {
    owner: '',
    institutionId: '',
    type: '',
    nickname: '',
    openingBalanceCents: 0,
    openingBalanceDate: today,
    closingDay: null,
    dueDay: null,
  };
}

export function accountToForm(account: Account): AccountFormModel {
  return {
    owner: account.ownerId ?? SHARED_OWNER,
    institutionId: account.institutionId,
    type: account.type,
    nickname: account.nickname,
    openingBalanceCents: account.openingBalanceCents,
    openingBalanceDate: account.openingBalanceDate,
    closingDay: account.closingDay,
    dueDay: account.dueDay,
  };
}

/** Só chamar com o formulário válido (o schema garante os campos preenchidos). */
export function formToBody(model: AccountFormModel): CreateAccountBody {
  return {
    ownerId: model.owner === SHARED_OWNER ? null : model.owner,
    institutionId: model.institutionId,
    type: model.type as AccountType,
    nickname: model.nickname.trim(),
    openingBalanceCents: model.openingBalanceCents ?? 0,
    openingBalanceDate: model.openingBalanceDate,
    ...(model.type === AccountType.CREDIT_CARD
      ? { closingDay: model.closingDay, dueDay: model.dueDay }
      : { closingDay: null, dueDay: null }),
  };
}

export function createAccountForm(
  model: WritableSignal<AccountFormModel>,
  action: () => Promise<undefined>,
) {
  return form(
    model,
    (path) => {
      required(path.owner, { message: 'Escolha o dono da conta.' });
      required(path.institutionId, { message: 'Escolha a instituição.' });
      required(path.type, { message: 'Escolha o tipo.' });
      required(path.nickname, { message: 'Informe um apelido.' });
      maxLength(path.nickname, ACCOUNT_NICKNAME_MAX_LENGTH, {
        message: `Use no máximo ${ACCOUNT_NICKNAME_MAX_LENGTH} caracteres.`,
      });
      validate(path.nickname, ({ value }) =>
        value().length > 0 && value().trim().length === 0
          ? { kind: 'blank', message: 'Informe um apelido.' }
          : undefined,
      );
      validate(path.openingBalanceCents, ({ value }) =>
        value() === null
          ? { kind: 'money', message: 'Informe um valor, ex.: 1.234,56.' }
          : undefined,
      );
      required(path.openingBalanceDate, { message: 'Informe a data do saldo.' });
      for (const day of [path.closingDay, path.dueDay]) {
        validate(day, ({ value, valueOf }) => {
          if (valueOf(path.type) !== AccountType.CREDIT_CARD) return undefined;
          const current = value();
          return current === null || !Number.isInteger(current) || current < 1 || current > 31
            ? { kind: 'day', message: 'Informe um dia de 1 a 31.' }
            : undefined;
        });
      }
    },
    { submission: { action } },
  );
}
