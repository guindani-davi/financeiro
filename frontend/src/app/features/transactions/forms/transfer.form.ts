import type { WritableSignal } from '@angular/core';
import { form, maxLength, required, validate } from '@angular/forms/signals';
import {
  type CreateTransferBody,
  TRANSACTION_DESCRIPTION_MAX_LENGTH,
  type Transfer,
} from '@financeiro/shared';

export interface TransferFormModel {
  fromAccountId: string;
  toAccountId: string;
  amountCents: number | null;
  /** `AAAA-MM-DD`. */
  transactionDate: string;
  /** `AAAA-MM` (campo `type="month"`). */
  referenceMonth: string;
  description: string;
}

export function emptyTransferForm(today: string): TransferFormModel {
  return {
    fromAccountId: '',
    toAccountId: '',
    amountCents: null,
    transactionDate: today,
    referenceMonth: today.slice(0, 7),
    description: 'Transferência',
  };
}

export function transferToForm(transfer: Transfer): TransferFormModel {
  return {
    fromAccountId: transfer.fromAccountId,
    toAccountId: transfer.toAccountId,
    amountCents: transfer.amountCents,
    transactionDate: transfer.transactionDate,
    referenceMonth: transfer.referenceMonth.slice(0, 7),
    description: transfer.description,
  };
}

export function transferFormToBody(model: TransferFormModel): CreateTransferBody {
  return {
    fromAccountId: model.fromAccountId,
    toAccountId: model.toAccountId,
    amountCents: model.amountCents ?? 0,
    transactionDate: model.transactionDate,
    referenceMonth: `${model.referenceMonth}-01`,
    description: model.description.trim(),
  };
}

export function createTransferForm(
  model: WritableSignal<TransferFormModel>,
  action: () => Promise<undefined>,
) {
  return form(
    model,
    (path) => {
      required(path.fromAccountId, { message: 'Escolha a conta de origem.' });
      required(path.toAccountId, { message: 'Escolha a conta de destino.' });
      validate(path.toAccountId, ({ value, valueOf }) =>
        value() !== '' && value() === valueOf(path.fromAccountId)
          ? { kind: 'same-account', message: 'Escolha uma conta diferente da origem.' }
          : undefined,
      );
      validate(path.amountCents, ({ value }) =>
        value() === null || (value() ?? 0) <= 0
          ? { kind: 'money', message: 'Informe um valor maior que zero, ex.: 1.234,56.' }
          : undefined,
      );
      required(path.transactionDate, { message: 'Informe a data.' });
      required(path.referenceMonth, { message: 'Informe o mês de competência.' });
      required(path.description, { message: 'Informe uma descrição.' });
      maxLength(path.description, TRANSACTION_DESCRIPTION_MAX_LENGTH, {
        message: `Use no máximo ${TRANSACTION_DESCRIPTION_MAX_LENGTH} caracteres.`,
      });
    },
    { submission: { action } },
  );
}
