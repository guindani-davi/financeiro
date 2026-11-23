import { CardBillStatus } from '@financeiro/shared';
import type { InstallmentRow } from '../repositories/i.cards.repository.js';
import { billStatus, installmentPlans } from './installment-plans.js';

const row = (overrides: Partial<InstallmentRow>): InstallmentRow => ({
  description: 'LOJA X',
  purchaseDate: '2026-08-10',
  transactionDate: '2026-11-10',
  installmentNumber: 1,
  installmentCount: 10,
  amountCents: -10_000,
  ...overrides,
});

describe('installment-plans', () => {
  it('situação da fatura pela soma paga', () => {
    expect(billStatus(50_000, 50_000)).toBe(CardBillStatus.PAID);
    expect(billStatus(50_000, 10_000)).toBe(CardBillStatus.PARTIALLY_PAID);
    expect(billStatus(50_000, 0)).toBe(CardBillStatus.UNPAID);
    expect(billStatus(0, 0)).toBe(CardBillStatus.PAID);
  });

  it('agrupa as parcelas da mesma compra e calcula o que falta', () => {
    const plans = installmentPlans([
      row({ installmentNumber: 2, description: 'LOJA X PARC 02/10' }),
      row({ installmentNumber: 3, description: 'LOJA X PARC 03/10' }),
      // Outra compra: mesmo valor, outra data.
      row({
        purchaseDate: '2026-10-01',
        installmentNumber: 1,
        installmentCount: 3,
        amountCents: -5_000,
      }),
    ]);
    expect(plans).toEqual([
      {
        description: 'LOJA X',
        purchaseDate: '2026-08-10',
        installmentCount: 10,
        lastInstallmentNumber: 3,
        installmentCents: 10_000,
        remainingCount: 7,
        remainingCents: 70_000,
      },
      {
        description: 'LOJA X',
        purchaseDate: '2026-10-01',
        installmentCount: 3,
        lastInstallmentNumber: 1,
        installmentCents: 5_000,
        remainingCount: 2,
        remainingCents: 10_000,
      },
    ]);
  });

  it('sem data da compra, agrupa pela descrição', () => {
    const plans = installmentPlans([
      row({
        purchaseDate: null,
        description: 'CURSO 1/6',
        installmentNumber: 1,
        installmentCount: 6,
      }),
      row({
        purchaseDate: null,
        description: 'CURSO 2/6',
        installmentNumber: 2,
        installmentCount: 6,
      }),
      row({
        purchaseDate: null,
        description: 'OUTRO 1/6',
        installmentNumber: 1,
        installmentCount: 6,
      }),
    ]);
    expect(plans.map((plan) => [plan.description, plan.lastInstallmentNumber])).toEqual([
      ['OUTRO', 1],
      ['CURSO', 2],
    ]);
  });
});
