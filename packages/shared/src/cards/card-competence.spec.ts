import { describe, expect, it } from 'vitest';
import { CardCompetence, cardCompetenceMonth } from './card-competence.js';

describe('cardCompetenceMonth', () => {
  it('no mês do vencimento, a competência é a fatura', () => {
    expect(cardCompetenceMonth('2026-12-01', CardCompetence.DUE_MONTH)).toBe('2026-12-01');
  });

  it('no mês anterior, volta um mês (inclusive na virada do ano)', () => {
    expect(cardCompetenceMonth('2026-12-01', CardCompetence.MONTH_BEFORE_DUE)).toBe('2026-11-01');
    expect(cardCompetenceMonth('2027-01-01', CardCompetence.MONTH_BEFORE_DUE)).toBe('2026-12-01');
  });
});
