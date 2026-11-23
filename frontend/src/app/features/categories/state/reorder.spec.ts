import { moveAmongVisible } from './reorder';

describe('moveAmongVisible', () => {
  it('troca com o vizinho visível e mantém os escondidos no lugar', () => {
    // "b" está arquivada (escondida): descer "a" pula "b" e troca com "c".
    expect(moveAmongVisible(['a', 'b', 'c', 'd'], ['a', 'c', 'd'], 'a', 1)).toEqual([
      'c',
      'b',
      'a',
      'd',
    ]);
  });

  it('sobe uma posição', () => {
    expect(moveAmongVisible(['a', 'b', 'c'], ['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
  });

  it('não move além das pontas nem ids desconhecidos', () => {
    expect(moveAmongVisible(['a', 'b'], ['a', 'b'], 'a', -1)).toBeNull();
    expect(moveAmongVisible(['a', 'b'], ['a', 'b'], 'b', 1)).toBeNull();
    expect(moveAmongVisible(['a', 'b'], ['a', 'b'], 'x', 1)).toBeNull();
  });
});
