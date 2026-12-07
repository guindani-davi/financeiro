import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { BarChart, type BarChartBar, chartAxis } from './bar-chart';

const BARS: BarChartBar[] = [
  { key: 'food', label: 'Alimentação', totalCents: 60_000, benefitCents: 40_000, order: 0 },
  {
    key: 'home',
    label: 'Moradia',
    totalCents: 140_000,
    benefitCents: 0,
    order: 1,
    selectable: true,
  },
  { key: 'ana', label: 'Mesada — Ana', totalCents: 0, benefitCents: 0, order: 99, muted: true },
];

describe('chartAxis', () => {
  it('arredonda o topo para um passo redondo', () => {
    expect(chartAxis(140_000)).toEqual({
      maxCents: 150_000,
      ticks: [0, 50_000, 100_000, 150_000],
    });
    expect(chartAxis(0).maxCents).toBeGreaterThan(0);
  });
});

describe('BarChart', () => {
  let fixture: ComponentFixture<BarChart>;
  const root = () => fixture.nativeElement as HTMLElement;
  const bars = () => [...root().querySelectorAll<HTMLButtonElement>('button[aria-label]')];
  const labels = () => bars().map((bar) => bar.getAttribute('aria-label')!.split(',')[0]);
  const button = (text: string) =>
    [...root().querySelectorAll('button')].find((item) => item.textContent?.trim() === text)!;
  const selected: string[] = [];

  beforeEach(async () => {
    selected.length = 0;
    fixture = TestBed.createComponent(BarChart);
    fixture.componentRef.setInput('bars', BARS);
    fixture.componentRef.setInput('label', 'Despesas');
    fixture.componentInstance.select.subscribe((key) => selected.push(key));
    await fixture.whenStable();
  });

  it('a altura é proporcional ao topo do eixo, não à maior barra', () => {
    const home = bars()[0]!.querySelector('span')!;
    expect(home.style.height).toBe(`${(140_000 / 150_000) * 100}%`);
  });

  it('ordena pelo maior valor ou pela ordem das categorias', async () => {
    expect(labels()).toEqual(['Moradia', 'Alimentação', 'Mesada — Ana']);
    button('Ordem das categorias').click();
    await fixture.whenStable();
    expect(labels()).toEqual(['Alimentação', 'Moradia', 'Mesada — Ana']);
  });

  it('mostra o valor e o % ao passar o mouse; só a barra selecionável avisa a tela', async () => {
    bars()[1]!.dispatchEvent(new Event('mouseenter'));
    await fixture.whenStable();
    expect(root().querySelector('[aria-live]')?.textContent?.replace(/\s+/g, ' ')).toMatch(
      /Alimentação\s*R\$\s*600,00\s*30%/,
    );
    bars()[1]!.click();
    bars()[0]!.click();
    expect(selected).toEqual(['home']);
    expect(bars()[0]!.getAttribute('aria-label')).toContain('Abrir subcategorias');
  });

  it('Bolso x benefício empilha a parte do benefício', async () => {
    const toggle = root().querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const food = bars()[1]!.querySelectorAll('span > span');
    expect(food).toHaveLength(2);
    expect((food[0] as HTMLElement).style.flexGrow).toBe('40000');
    expect((food[1] as HTMLElement).style.flexGrow).toBe('20000');
    expect(root().textContent).toContain('Benefício');
  });
});
