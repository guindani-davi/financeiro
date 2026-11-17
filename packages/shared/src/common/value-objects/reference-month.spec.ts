import { describe, expect, it } from 'vitest';
import { ReferenceMonth } from './reference-month.js';

describe('ReferenceMonth', () => {
  it('valida ano e mês', () => {
    expect(() => ReferenceMonth.of(2026, 0)).toThrow(RangeError);
    expect(() => ReferenceMonth.of(2026, 13)).toThrow(RangeError);
    expect(() => ReferenceMonth.of(2026.5, 1)).toThrow(RangeError);
  });

  it('lê uma data ISO ignorando o dia', () => {
    expect(ReferenceMonth.fromIsoDate('2026-11-16').toIsoDate()).toBe('2026-11-01');
    expect(() => ReferenceMonth.fromIsoDate('16/11/2026')).toThrow(RangeError);
  });

  it('usa o fuso de São Paulo para instantes', () => {
    // 01/12/2026 01:00 UTC ainda é 30/11/2026 22:00 em São Paulo
    const instant = new Date(Date.UTC(2026, 11, 1, 1, 0));
    expect(ReferenceMonth.fromInstant(instant).toIsoDate()).toBe('2026-11-01');
  });

  it('avança e volta meses atravessando o ano', () => {
    const december = ReferenceMonth.of(2026, 12);
    expect(december.next().toIsoDate()).toBe('2027-01-01');
    expect(ReferenceMonth.of(2027, 1).previous().equals(december)).toBe(true);
    expect(december.plusMonths(-12).toIsoDate()).toBe('2025-12-01');
    expect(december.plusMonths(25).toIsoDate()).toBe('2029-01-01');
  });

  it('compara meses', () => {
    const november = ReferenceMonth.of(2026, 11);
    expect(november.isBefore(november.next())).toBe(true);
    expect(november.compareTo(november.previous())).toBe(1);
  });

  it('formata em português', () => {
    expect(ReferenceMonth.of(2026, 11).format()).toBe('novembro de 2026');
  });

  it('serializa como data ISO do dia 1', () => {
    expect(JSON.stringify({ month: ReferenceMonth.of(2026, 3) })).toBe('{"month":"2026-03-01"}');
  });
});
