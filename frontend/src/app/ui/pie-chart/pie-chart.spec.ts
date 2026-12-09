import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { ChartItem } from '../charts/chart-item';
import { OTHERS_KEY, PieChart, pieSlices } from './pie-chart';

const item = (key: string, totalCents: number, extra: Partial<ChartItem> = {}): ChartItem => ({
  key,
  label: key,
  totalCents,
  benefitCents: 0,
  order: 0,
  ...extra,
});

const ITEMS: ChartItem[] = [
  item('Moradia', 300_000, { order: 1, selectable: true }),
  item('Alimentação', 150_000, { order: 3, selectable: true }),
  item('Mesada — Josy', 100_000, { order: 99, muted: true }),
  item('Transporte', 50_000, { order: 4, selectable: true }),
  item('Saúde', 40_000, { order: 5, selectable: true }),
  item('Pet Shop', 20_000, { order: 6, selectable: true }),
  item('Outras despesas', 10_000, { order: 2, selectable: true }),
];

describe('pieSlices', () => {
  it('5 fatias próprias + "Outras", que somam a volta inteira', () => {
    const slices = pieSlices(ITEMS);
    expect(slices.map((slice) => slice.key)).toEqual([
      'Moradia',
      'Alimentação',
      'Mesada — Josy',
      'Transporte',
      'Saúde',
      OTHERS_KEY,
    ]);
    const gaps = slices.length * 0.5;
    expect(slices.reduce((sum, slice) => sum + slice.length, 0) + gaps).toBeCloseTo(100);
    expect(slices.at(-1)).toMatchObject({ label: 'Outras', totalCents: 30_000, item: null });
  });

  it('a mesada do outro fica cinza; uma fatia só não tem respiro', () => {
    expect(pieSlices(ITEMS)[2]).toMatchObject({ tone: 'neutral' });
    expect(pieSlices([item('Moradia', 10)])[0]!.length).toBe(100);
    expect(pieSlices([])).toEqual([]);
  });
});

describe('PieChart', () => {
  let fixture: ComponentFixture<PieChart>;
  const root = () => fixture.nativeElement as HTMLElement;
  const legend = () => [...root().querySelectorAll<HTMLButtonElement>('li button')];
  const legendLabels = () =>
    legend().map((entry) => entry.getAttribute('aria-label')!.split(',')[0]);
  const selected: string[] = [];

  beforeEach(async () => {
    selected.length = 0;
    fixture = TestBed.createComponent(PieChart);
    fixture.componentRef.setInput('items', ITEMS);
    fixture.componentRef.setInput('label', 'Despesas');
    fixture.componentInstance.select.subscribe((key) => selected.push(key));
    await fixture.whenStable();
  });

  it('desenha 6 fatias e lista as 7 categorias na legenda', () => {
    expect(root().querySelectorAll('circle[data-slice]')).toHaveLength(6);
    expect(legend()).toHaveLength(7);
    const tones = [...root().querySelectorAll('[data-tone]')].map((dot) =>
      dot.getAttribute('data-tone'),
    );
    expect(tones.filter((tone) => tone === 'others')).toHaveLength(2);
  });

  it('o centro mostra o total e, ao passar o mouse, o valor e o % do item', async () => {
    const center = () => root().querySelector('[aria-live]')?.textContent?.replace(/\s+/g, ' ');
    expect(center()).toMatch(/Total\s*R\$\s*6\.700,00/);
    legend()[1]!.dispatchEvent(new Event('mouseenter'));
    await fixture.whenStable();
    expect(center()).toMatch(/Alimentação\s*R\$\s*1\.500,00\s*22%/);
  });

  it('só a categoria selecionável avisa a tela; "Outras" e a mesada do outro não', async () => {
    legend()[0]!.click();
    legend()[2]!.click();
    root()
      .querySelector<SVGElement>(`circle[data-slice="${OTHERS_KEY}"]`)!
      .dispatchEvent(new Event('click'));
    root()
      .querySelector<SVGElement>('circle[data-slice="Alimentação"]')!
      .dispatchEvent(new Event('click'));
    expect(selected).toEqual(['Moradia', 'Alimentação']);
  });

  it('Ordenar muda a legenda, não as fatias', async () => {
    [...root().querySelectorAll('button')]
      .find((entry) => entry.textContent?.trim() === 'Ordem das categorias')!
      .click();
    await fixture.whenStable();
    expect(legendLabels().slice(0, 3)).toEqual(['Moradia', 'Outras despesas', 'Alimentação']);
    expect(root().querySelector('circle[data-slice]')?.getAttribute('data-slice')).toBe('Moradia');
  });
});
