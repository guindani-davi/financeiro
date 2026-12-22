import type { WritableSignal } from '@angular/core';
import { form, maxLength, required, validate } from '@angular/forms/signals';
import { sharesProblem } from '../../../ui/split-editor/split-editor';
import {
  AdjustmentDirection,
  type CreateTransactionBody,
  type ManualTransactionType,
  type SplitShare,
  type Transaction,
  TRANSACTION_DESCRIPTION_MAX_LENGTH,
  TransactionType,
} from '@financeiro/shared';

export interface TransactionFormModel {
  type: ManualTransactionType;
  accountId: string;
  /** `AAAA-MM-DD`. */
  transactionDate: string;
  /** `AAAA-MM` (campo `type="month"`). */
  referenceMonth: string;
  /** Sem sinal, em centavos. */
  amountCents: number | null;
  description: string;
  adjustmentDirection: AdjustmentDirection;
}

/** Linha do editor de itens (fora do Signal Forms: a lista muda de tamanho). */
export interface ItemRow {
  /** Só para o `track` do template. */
  readonly key: number;
  /** Item que já existe (edição): mantém o id e os reembolsos vinculados a ele. */
  id?: string;
  subcategoryId: string;
  amountCents: number | null;
  notes: string;
  /** Rateio com pessoas (UC-41). */
  shares: SplitShare[];
}

export function emptyTransactionForm(today: string): TransactionFormModel {
  return {
    type: TransactionType.EXPENSE,
    accountId: '',
    transactionDate: today,
    referenceMonth: today.slice(0, 7),
    amountCents: null,
    description: '',
    adjustmentDirection: AdjustmentDirection.INCREASE,
  };
}

export function transactionToForm(transaction: Transaction): TransactionFormModel {
  return {
    type: transaction.type as ManualTransactionType,
    accountId: transaction.accountId,
    transactionDate: transaction.transactionDate,
    // No cartão, o campo é a fatura (a competência sai dela no servidor).
    referenceMonth: (transaction.billMonth ?? transaction.referenceMonth).slice(0, 7),
    amountCents: Math.abs(transaction.amountCents),
    description: transaction.description,
    adjustmentDirection:
      transaction.amountCents < 0 ? AdjustmentDirection.DECREASE : AdjustmentDirection.INCREASE,
  };
}

/** Ajuste e reembolso não têm itens (o reembolso tem vínculos, UC-42). */
export function takesItems(type: ManualTransactionType): boolean {
  return type === TransactionType.EXPENSE || type === TransactionType.INCOME;
}

/** Problema nos itens, para mostrar abaixo deles; `null` = tudo certo. */
export function itemsProblem(
  model: TransactionFormModel,
  items: readonly ItemRow[],
): string | null {
  if (!takesItems(model.type)) return null;
  if (items.length === 0) return 'Adicione pelo menos um item';
  if (items.some((item) => !item.subcategoryId)) return 'Escolha a subcategoria de cada item';
  if (items.some((item) => item.amountCents === null || item.amountCents <= 0)) {
    return 'Cada item precisa de um valor maior que zero';
  }
  const sum = items.reduce((total, item) => total + (item.amountCents ?? 0), 0);
  if (model.amountCents !== null && sum !== model.amountCents) {
    return 'A soma dos itens precisa ser igual ao valor da transação';
  }
  for (const item of items) {
    const problem = sharesProblem(item.amountCents, item.shares);
    if (problem) return problem;
  }
  return null;
}

/** Só chamar com o formulário e os itens válidos. */
export function formToBody(
  model: TransactionFormModel,
  items: readonly ItemRow[],
): CreateTransactionBody {
  const isAdjustment = model.type === TransactionType.ADJUSTMENT;
  return {
    accountId: model.accountId,
    type: model.type,
    transactionDate: model.transactionDate,
    referenceMonth: `${model.referenceMonth}-01`,
    amountCents: model.amountCents ?? 0,
    description: model.description.trim(),
    ...(isAdjustment && { adjustmentDirection: model.adjustmentDirection }),
    items: !takesItems(model.type)
      ? []
      : items.map((item) => ({
          ...(item.id && { id: item.id }),
          subcategoryId: item.subcategoryId,
          amountCents: item.amountCents ?? 0,
          notes: item.notes.trim() || null,
          shares: model.type === TransactionType.EXPENSE ? item.shares : [],
        })),
  };
}

export function createTransactionForm(
  model: WritableSignal<TransactionFormModel>,
  action: () => Promise<undefined>,
) {
  return form(
    model,
    (path) => {
      required(path.accountId, { message: 'Escolha a conta' });
      required(path.transactionDate, { message: 'Informe a data' });
      required(path.referenceMonth, { message: 'Informe o mês de competência' });
      required(path.description, { message: 'Informe uma descrição' });
      maxLength(path.description, TRANSACTION_DESCRIPTION_MAX_LENGTH, {
        message: `Use no máximo ${TRANSACTION_DESCRIPTION_MAX_LENGTH} caracteres`,
      });
      validate(path.description, ({ value }) =>
        value().length > 0 && value().trim().length === 0
          ? { kind: 'blank', message: 'Informe uma descrição' }
          : undefined,
      );
      validate(path.amountCents, ({ value }) =>
        value() === null || (value() ?? 0) <= 0
          ? { kind: 'money', message: 'Informe um valor maior que zero, ex.: 1.234,56' }
          : undefined,
      );
    },
    { submission: { action } },
  );
}
