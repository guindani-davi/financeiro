const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Valor monetário em BRL, guardado como centavos inteiros.
 * Imutável: toda operação devolve uma nova instância.
 */
export class Money {
  private constructor(private readonly cents: number) {}

  static fromCents(cents: number): Money {
    if (!Number.isSafeInteger(cents)) {
      throw new RangeError(`Money exige centavos inteiros; recebido: ${cents}`);
    }
    return new Money(cents === 0 ? 0 : cents);
  }

  static zero(): Money {
    return new Money(0);
  }

  static sum(values: readonly Money[]): Money {
    return values.reduce((total, value) => total.add(value), Money.zero());
  }

  add(other: Money): Money {
    return Money.fromCents(this.cents + other.cents);
  }

  subtract(other: Money): Money {
    return Money.fromCents(this.cents - other.cents);
  }

  /** Multiplica e arredonda para o centavo mais próximo (meio centavo se afasta do zero). */
  multiply(factor: number): Money {
    if (!Number.isFinite(factor)) {
      throw new RangeError(`Fator inválido: ${factor}`);
    }
    const raw = this.cents * factor;
    return Money.fromCents(Math.sign(raw) * Math.round(Math.abs(raw)));
  }

  negate(): Money {
    return Money.fromCents(-this.cents);
  }

  abs(): Money {
    return Money.fromCents(Math.abs(this.cents));
  }

  /**
   * Divide em partes iguais sem perder centavos.
   * Os centavos que sobram vão, um a um, para as primeiras partes.
   */
  splitEvenly(parts: number): Money[] {
    if (!Number.isInteger(parts) || parts < 1) {
      throw new RangeError(`Número de partes inválido: ${parts}`);
    }
    const sign = this.cents < 0 ? -1 : 1;
    const absolute = Math.abs(this.cents);
    const base = Math.floor(absolute / parts);
    const remainder = absolute % parts;
    return Array.from({ length: parts }, (_, index) =>
      Money.fromCents(sign * (base + (index < remainder ? 1 : 0))),
    );
  }

  isZero(): boolean {
    return this.cents === 0;
  }

  isPositive(): boolean {
    return this.cents > 0;
  }

  isNegative(): boolean {
    return this.cents < 0;
  }

  compareTo(other: Money): -1 | 0 | 1 {
    return this.cents === other.cents ? 0 : this.cents < other.cents ? -1 : 1;
  }

  equals(other: Money): boolean {
    return this.cents === other.cents;
  }

  toCents(): number {
    return this.cents;
  }

  /** "R$ 1.234,56" (com espaço não separável, como o Intl gera). */
  format(): string {
    return BRL_FORMATTER.format(this.cents / 100);
  }

  /** Na API, dinheiro trafega como centavos inteiros. */
  toJSON(): number {
    return this.cents;
  }
}
