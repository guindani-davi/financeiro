import { describe, expect, it } from 'vitest';
import { addMonthsToDate, cardBillDates, cardBillMonth } from './card-cycle.js';

describe('card-cycle', () => {
  it('fecha e vence no mesmo mês quando o vencimento vem depois do fechamento', () => {
    // Fecha dia 3, vence dia 10.
    expect(cardBillMonth('2026-11-02', 3, 10)).toBe('2026-11-01');
    expect(cardBillMonth('2026-11-04', 3, 10)).toBe('2026-12-01');
    expect(cardBillDates('2026-12-01', 3, 10)).toEqual({
      closingDate: '2026-12-03',
      dueDate: '2026-12-10',
    });
  });

  it('vence no mês seguinte ao fechamento quando o dia é menor', () => {
    // Fecha dia 25, vence dia 5 do mês seguinte.
    expect(cardBillMonth('2026-11-24', 25, 5)).toBe('2026-12-01');
    expect(cardBillMonth('2026-11-26', 25, 5)).toBe('2027-01-01');
    expect(cardBillDates('2027-01-01', 25, 5)).toEqual({
      closingDate: '2026-12-25',
      dueDate: '2027-01-05',
    });
  });

  it('usa o último dia nos meses mais curtos', () => {
    expect(cardBillDates('2027-02-01', 31, 31).closingDate).toBe('2027-01-31');
    expect(cardBillDates('2027-02-01', 30, 31).dueDate).toBe('2027-02-28');
    expect(cardBillMonth('2027-02-27', 30, 10)).toBe('2027-03-01');
    // Fevereiro fecha no dia 28: a compra desse dia já vai para a fatura seguinte.
    expect(cardBillMonth('2027-02-28', 30, 10)).toBe('2027-04-01');
  });

  it('a compra do dia do fechamento cai na fatura seguinte (o banco fecha no começo do dia)', () => {
    // Fecha dia 1, vence dia 8.
    expect(cardBillMonth('2026-10-31', 1, 8)).toBe('2026-11-01');
    expect(cardBillMonth('2026-11-01', 1, 8)).toBe('2026-12-01');
    expect(cardBillMonth('2026-11-02', 1, 8)).toBe('2026-12-01');
    // Os exemplos do guia.
    expect(cardBillMonth('2026-11-03', 3, 10)).toBe('2026-12-01');
    expect(cardBillMonth('2026-11-25', 25, 5)).toBe('2027-01-01');
  });

  it('soma meses mantendo o dia (ou o último)', () => {
    expect(addMonthsToDate('2026-11-15', 1)).toBe('2026-12-15');
    expect(addMonthsToDate('2026-11-30', 3)).toBe('2027-02-28');
    expect(addMonthsToDate('2026-01-31', -2)).toBe('2025-11-30');
  });
});
