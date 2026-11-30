import {
  type FinancingContract,
  type FinancingInstallment,
  FinancingPrepaymentMode,
} from '@financeiro/shared';
import { balanceAt, monthlyRate, sacProjection } from './sac.js';

const contract: FinancingContract = {
  id: 'c',
  accountId: 'acc',
  principalCents: 25_000_000,
  contractDate: '2025-01-01',
  annualRateBp: 1_200,
  termMonths: 15,
  initialBalanceCents: 120_000,
  firstInstallmentNumber: 13,
  firstDueDate: '2026-01-10',
  updatedAt: 'x',
};

const installment = (
  number: number,
  amortizationCents: number,
  paidOn: string | null,
): FinancingInstallment => ({
  id: `i${number}`,
  number,
  dueDate: `2026-${String(number - 12).padStart(2, '0')}-10`,
  totalCents: amortizationCents + 1_000 + 300,
  amortizationCents,
  interestCents: 1_000,
  insuranceCents: 200,
  feesCents: 100,
  paidOn,
  transactionId: null,
});

describe('sac', () => {
  it('taxa mensal equivalente', () => {
    expect(monthlyRate(1_200)).toBeCloseTo(0.009489, 5);
    expect(monthlyRate(0)).toBe(0);
  });

  it('saldo devedor: inicial − amortizações pagas − extras, até a data (G33)', () => {
    const installments = [installment(13, 40_000, '2026-01-09'), installment(14, 40_000, null)];
    const extras = [
      { prepaidOn: '2026-01-20', amountCents: 10_000, mode: FinancingPrepaymentMode.REDUCE_TERM },
    ];
    expect(balanceAt(contract, installments, extras, '2026-01-15')).toBe(80_000);
    expect(balanceAt(contract, installments, extras, '2026-01-31')).toBe(70_000);
  });

  it('sem parcela lançada: amortização = saldo ÷ parcelas pelo prazo', () => {
    const projection = sacProjection(contract, [], []);
    expect(projection.rows.map((row) => row.amortizationCents)).toEqual([40_000, 40_000, 40_000]);
    expect(projection.rows[0]).toMatchObject({
      number: 13,
      dueDate: '2026-01-10',
      interestCents: Math.round(120_000 * monthlyRate(1_200)),
      balanceAfterCents: 80_000,
    });
    expect(projection.endDate).toBe('2026-03-10');
  });

  it('amortização do boleto abaixo de saldo ÷ restantes: usa saldo ÷ restantes (sem resto no fim)', () => {
    const projection = sacProjection(contract, [installment(13, 30_000, '2026-01-10')], []);
    // Saldo 90.000 em 2 parcelas: 45.000 cada.
    expect(projection.rows.map((row) => row.amortizationCents)).toEqual([45_000, 45_000]);
  });

  it('extra que reduz o prazo mantém a amortização e encurta', () => {
    const projection = sacProjection(
      contract,
      [installment(13, 40_000, '2026-01-10')],
      [{ prepaidOn: '2026-01-20', amountCents: 40_000, mode: FinancingPrepaymentMode.REDUCE_TERM }],
    );
    expect(projection.rows.map((row) => [row.number, row.amortizationCents])).toEqual([
      [14, 40_000],
    ]);
    expect(projection.rows[0]).toMatchObject({ insuranceCents: 200, feesCents: 100 });
  });

  it('extra que reduz a parcela mantém o prazo e recalcula a amortização', () => {
    const projection = sacProjection(
      contract,
      [installment(13, 40_000, '2026-01-10')],
      [
        {
          prepaidOn: '2026-01-20',
          amountCents: 40_000,
          mode: FinancingPrepaymentMode.REDUCE_INSTALLMENT,
        },
      ],
    );
    expect(projection.rows.map((row) => row.amortizationCents)).toEqual([20_000, 20_000]);
    expect(projection.remainingInstallments).toBe(2);
  });

  it('quitado ou no fim do prazo: nada a projetar', () => {
    const done = sacProjection(contract, [installment(13, 120_000, '2026-01-10')], []);
    expect(done).toEqual({ rows: [], remainingInstallments: 0, interestCents: 0, endDate: null });
  });
});
