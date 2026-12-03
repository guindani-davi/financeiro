import { CardBillStatus } from '@financeiro/shared';
import type { InstallmentRow } from '../repositories/i.cards.repository.js';
import { cardBills, installmentPlans } from './card-bills.js';

describe('card-bills', () => {
  // Fecha dia 3, vence dia 10.
  it('pagamentos quitam as faturas mais antigas primeiro; a do mês atual ainda está aberta', () => {
    const bills = cardBills(
      [
        { referenceMonth: '2026-10-01', chargesCents: 50_000, paymentsCents: 0 },
        { referenceMonth: '2026-11-01', chargesCents: 30_000, paymentsCents: 60_000 },
        { referenceMonth: '2026-12-01', chargesCents: 20_000, paymentsCents: 0 },
      ],
      3,
      10,
      '2026-11-20',
    );
    expect(bills.map((bill) => [bill.referenceMonth, bill.paidCents, bill.status])).toEqual([
      ['2026-12-01', 0, CardBillStatus.OPEN],
      ['2026-11-01', 10_000, CardBillStatus.PARTIALLY_PAID],
      ['2026-10-01', 50_000, CardBillStatus.PAID],
    ]);
    expect(bills[0]).toMatchObject({ closingDate: '2026-12-03', dueDate: '2026-12-10' });
  });

  it('no dia do fechamento a fatura já está fechada', () => {
    const bill = (today: string) =>
      cardBills(
        [{ referenceMonth: '2026-11-01', chargesCents: 30_000, paymentsCents: 0 }],
        3,
        10,
        today,
      )[0]?.status;
    expect(bill('2026-11-02')).toBe(CardBillStatus.OPEN);
    expect(bill('2026-11-03')).toBe(CardBillStatus.UNPAID);
  });

  it('fatura só de estorno (crédito) conta como paga', () => {
    const [bill] = cardBills(
      [{ referenceMonth: '2026-10-01', chargesCents: -5_000, paymentsCents: 0 }],
      3,
      10,
      '2026-11-20',
    );
    expect(bill?.status).toBe(CardBillStatus.PAID);
  });

  it('parcelamentos: o que falta são as parcelas depois do mês atual', () => {
    const row = (referenceMonth: string, number: number): InstallmentRow => ({
      description: 'Geladeira',
      purchaseDate: '2026-10-15',
      referenceMonth,
      installmentNumber: number,
      installmentCount: 3,
      amountCents: -100_000,
    });
    const plans = installmentPlans(
      [row('2026-11-01', 1), row('2026-12-01', 2), row('2027-01-01', 3)],
      '2026-11-01',
    );
    expect(plans).toEqual([
      {
        description: 'Geladeira',
        purchaseDate: '2026-10-15',
        installmentCount: 3,
        totalCents: 300_000,
        remainingCount: 2,
        remainingCents: 200_000,
      },
    ]);
    expect(installmentPlans([row('2026-11-01', 1)], '2026-11-01')).toEqual([]);
  });
});
