import { describe, expect, it } from 'vitest';
import { Money } from './money.js';

describe('Money', () => {
  it('rejeita valores que não são centavos inteiros', () => {
    expect(() => Money.fromCents(10.5)).toThrow(RangeError);
    expect(() => Money.fromCents(Number.NaN)).toThrow(RangeError);
    expect(() => Money.fromCents(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });

  it('soma e subtrai sem erro de ponto flutuante', () => {
    const total = Money.fromCents(10).add(Money.fromCents(20));
    expect(total.toCents()).toBe(30);
    expect(total.subtract(Money.fromCents(45)).toCents()).toBe(-15);
  });

  it('soma uma lista', () => {
    expect(Money.sum([Money.fromCents(1), Money.fromCents(2), Money.fromCents(3)]).toCents()).toBe(
      6,
    );
    expect(Money.sum([]).isZero()).toBe(true);
  });

  it('multiplica arredondando meio centavo para longe do zero', () => {
    expect(Money.fromCents(5).multiply(0.5).toCents()).toBe(3);
    expect(Money.fromCents(-5).multiply(0.5).toCents()).toBe(-3);
    expect(Money.fromCents(1000).multiply(1.2).toCents()).toBe(1200);
  });

  it('divide em partes iguais e dá os centavos que sobram às primeiras partes', () => {
    const parts = Money.fromCents(1000).splitEvenly(3);
    expect(parts.map((part) => part.toCents())).toEqual([334, 333, 333]);
    expect(Money.sum(parts).toCents()).toBe(1000);
  });

  it('divide valores negativos preservando o sinal', () => {
    const parts = Money.fromCents(-1001).splitEvenly(2);
    expect(parts.map((part) => part.toCents())).toEqual([-501, -500]);
  });

  it('rejeita número de partes inválido', () => {
    expect(() => Money.fromCents(100).splitEvenly(0)).toThrow(RangeError);
    expect(() => Money.fromCents(100).splitEvenly(1.5)).toThrow(RangeError);
  });

  it('compara valores', () => {
    const one = Money.fromCents(100);
    expect(one.equals(Money.fromCents(100))).toBe(true);
    expect(one.compareTo(Money.fromCents(200))).toBe(-1);
    expect(one.compareTo(Money.fromCents(50))).toBe(1);
    expect(Money.fromCents(-1).isNegative()).toBe(true);
    expect(Money.fromCents(1).isPositive()).toBe(true);
  });

  it('formata em reais', () => {
    expect(Money.fromCents(123456).format().replace(/\s/g, ' ')).toBe('R$ 1.234,56');
    expect(Money.fromCents(-990).format().replace(/\s/g, ' ')).toBe('-R$ 9,90');
  });

  it('serializa como centavos', () => {
    expect(JSON.stringify({ amount: Money.fromCents(4250) })).toBe('{"amount":4250}');
  });

  describe('parse', () => {
    it.each([
      ['1.234,56', 123456],
      ['1234,56', 123456],
      ['1234,5', 123450],
      ['10', 1000],
      ['-10,01', -1001],
      ['R$ 1.000.000,00', 100000000],
      ['12.50', 1250],
      ['12.5', 1250],
      ['1.234', 123400],
      ['0,07', 7],
    ])('lê "%s" como %i centavos', (text, cents) => {
      expect(Money.parse(text)?.toCents()).toBe(cents);
    });

    it.each(['', 'abc', '1,234', '1.2.3', '10,', '--1', '1,2,3'])('recusa "%s"', (text) => {
      expect(Money.parse(text)).toBeNull();
    });
  });

  it('formata sem o símbolo para campos de valor', () => {
    expect(Money.fromCents(123456).formatPlain()).toBe('1.234,56');
    expect(Money.fromCents(-5).formatPlain()).toBe('-0,05');
  });
});
