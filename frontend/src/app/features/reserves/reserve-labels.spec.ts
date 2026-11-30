import { ReserveShareKind } from '@financeiro/shared';
import { formatPercent, parsePercent, projectionLabel, shareLabel } from './reserve-labels';

describe('reserve-labels', () => {
  it('lê o percentual em centésimos de ponto, de 0,01 a 100', () => {
    expect(parsePercent('60')).toBe(6_000);
    expect(parsePercent('12,5')).toBe(1_250);
    expect(parsePercent('100')).toBe(10_000);
    expect(parsePercent('0')).toBeNull();
    expect(parsePercent('100,01')).toBeNull();
    expect(parsePercent('abc')).toBeNull();
  });

  it('descreve a parte da caixinha', () => {
    expect(shareLabel({ shareKind: ReserveShareKind.FULL, shareValue: null })).toBe('integral');
    expect(shareLabel({ shareKind: ReserveShareKind.PERCENT, shareValue: 1_250 })).toBe('12,5%');
    expect(shareLabel({ shareKind: ReserveShareKind.AMOUNT, shareValue: 20_000 })).toMatch(
      /R\$\s*200,00/,
    );
    expect(formatPercent(6_000)).toBe('60');
  });

  it('projeção', () => {
    expect(projectionLabel(4, true)).toContain('chega em 4 meses');
    expect(projectionLabel(1, true)).toContain('chega em 1 mês');
    expect(projectionLabel(null, true)).toContain('Sem projeção');
    expect(projectionLabel(null, false)).toBe('Sem alvo definido.');
  });
});
