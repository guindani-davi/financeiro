import { OccurrenceDisplayStatus, OccurrenceStatus } from '@financeiro/shared';
import { addDaysTo, addMonths, displayStatusOf, monthOf } from './months.js';

describe('months', () => {
  it('soma meses atravessando o ano', () => {
    expect(addMonths('2026-12-01', 1)).toBe('2027-01-01');
    expect(addMonths('2027-01-01', -1)).toBe('2026-12-01');
  });

  it('pega o mês de uma data', () => {
    expect(monthOf('2026-11-26')).toBe('2026-11-01');
  });

  it('soma dias atravessando o mês', () => {
    expect(addDaysTo('2026-11-28', 5)).toBe('2026-12-03');
  });

  it('atrasada é prevista com vencimento passado (G19)', () => {
    expect(displayStatusOf(OccurrenceStatus.EXPECTED, '2026-11-25', '2026-11-26')).toBe(
      OccurrenceDisplayStatus.OVERDUE,
    );
    expect(displayStatusOf(OccurrenceStatus.EXPECTED, '2026-11-26', '2026-11-26')).toBe(
      OccurrenceDisplayStatus.EXPECTED,
    );
    expect(displayStatusOf(OccurrenceStatus.SETTLED, '2026-11-01', '2026-11-26')).toBe(
      OccurrenceDisplayStatus.SETTLED,
    );
  });
});
