import { groupByCategory } from './category-groups';

describe('groupByCategory', () => {
  const option = (categoryName: string, name: string) => ({ categoryName, name });

  it('agrupa pela categoria mantendo a ordem em que vieram', () => {
    const groups = groupByCategory([
      option('Alimentação', 'Mercado'),
      option('Alimentação', 'Delivery'),
      option('Casa', 'Luz'),
      option('Casa', 'Água'),
    ]);
    expect(groups.map((group) => [group.categoryName, group.options.map((o) => o.name)])).toEqual([
      ['Alimentação', ['Mercado', 'Delivery']],
      ['Casa', ['Luz', 'Água']],
    ]);
  });

  it('junta a mesma categoria num grupo só, mesmo vindo intercalada', () => {
    const groups = groupByCategory([
      option('Casa', 'Luz'),
      option('Alimentação', 'Mercado'),
      option('Casa', 'Água'),
    ]);
    expect(groups.map((group) => [group.categoryName, group.options.map((o) => o.name)])).toEqual([
      ['Casa', ['Luz', 'Água']],
      ['Alimentação', ['Mercado']],
    ]);
  });

  it('sem opções, sem grupos', () => {
    expect(groupByCategory([])).toEqual([]);
  });
});
