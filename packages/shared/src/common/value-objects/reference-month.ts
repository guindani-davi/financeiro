const BUSINESS_TIME_ZONE = 'America/Sao_Paulo';
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const YEAR_MONTH_IN_BUSINESS_TZ = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  timeZone: BUSINESS_TIME_ZONE,
});

/**
 * Mês de competência (ano + mês). No banco é um `date` no dia 1.
 * Imutável.
 */
export class ReferenceMonth {
  private constructor(
    readonly year: number,
    readonly month: number,
  ) {}

  static of(year: number, month: number): ReferenceMonth {
    if (!Number.isInteger(year) || year < 1900 || year > 9999) {
      throw new RangeError(`Ano inválido: ${year}`);
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new RangeError(`Mês inválido: ${month}`);
    }
    return new ReferenceMonth(year, month);
  }

  /** Aceita qualquer data ISO (`AAAA-MM-DD`); o dia é ignorado. */
  static fromIsoDate(isoDate: string): ReferenceMonth {
    const match = ISO_DATE.exec(isoDate);
    if (!match) {
      throw new RangeError(`Data ISO inválida: ${isoDate}`);
    }
    return ReferenceMonth.of(Number(match[1]), Number(match[2]));
  }

  /** Mês de um instante, no fuso America/Sao_Paulo. */
  static fromInstant(instant: Date): ReferenceMonth {
    const [year, month] = YEAR_MONTH_IN_BUSINESS_TZ.format(instant).split('-');
    return ReferenceMonth.of(Number(year), Number(month));
  }

  plusMonths(amount: number): ReferenceMonth {
    if (!Number.isInteger(amount)) {
      throw new RangeError(`Quantidade de meses inválida: ${amount}`);
    }
    const index = this.year * 12 + (this.month - 1) + amount;
    return ReferenceMonth.of(Math.floor(index / 12), (index % 12) + 1);
  }

  next(): ReferenceMonth {
    return this.plusMonths(1);
  }

  previous(): ReferenceMonth {
    return this.plusMonths(-1);
  }

  compareTo(other: ReferenceMonth): -1 | 0 | 1 {
    const difference = this.year * 12 + this.month - (other.year * 12 + other.month);
    return difference === 0 ? 0 : difference < 0 ? -1 : 1;
  }

  isBefore(other: ReferenceMonth): boolean {
    return this.compareTo(other) < 0;
  }

  equals(other: ReferenceMonth): boolean {
    return this.compareTo(other) === 0;
  }

  /** `AAAA-MM-01`, o formato gravado no banco. */
  toIsoDate(): string {
    return `${String(this.year).padStart(4, '0')}-${String(this.month).padStart(2, '0')}-01`;
  }

  /** "novembro de 2026". */
  format(): string {
    return MONTH_FORMATTER.format(new Date(Date.UTC(this.year, this.month - 1, 1)));
  }

  toJSON(): string {
    return this.toIsoDate();
  }

  toString(): string {
    return this.toIsoDate();
  }
}
