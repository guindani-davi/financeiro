import { type ChartItem, chartItemLabel, percentOf, sortItems } from './chart-item';

const ITEMS: ChartItem[] = [
  { key: 'food', label: 'Alimentação', totalCents: 60_000, benefitCents: 0, order: 2 },
  {
    key: 'home',
    label: 'Moradia',
    totalCents: 140_000,
    benefitCents: 0,
    order: 1,
    selectable: true,
  },
];

describe('chart-item', () => {
  it('ordena pelo maior valor ou pela ordem das categorias', () => {
    expect(sortItems(ITEMS, 'total').map((item) => item.key)).toEqual(['home', 'food']);
    expect(sortItems(ITEMS, 'order').map((item) => item.key)).toEqual(['home', 'food']);
    expect(sortItems([...ITEMS].reverse(), 'order').map((item) => item.key)).toEqual([
      'home',
      'food',
    ]);
  });

  it('calcula o % do total, com zero quando não há total', () => {
    expect(percentOf(60_000, 200_000)).toBe(30);
    expect(percentOf(1, 0)).toBe(0);
  });

  it('monta o rótulo para leitores de tela', () => {
    expect(chartItemLabel(ITEMS[1]!, 200_000).replace(/\s/g, ' ')).toBe(
      'Moradia, R$ 1.400,00, 70%. Abrir subcategorias',
    );
    expect(chartItemLabel(ITEMS[0]!, 200_000)).not.toContain('Abrir');
  });
});
