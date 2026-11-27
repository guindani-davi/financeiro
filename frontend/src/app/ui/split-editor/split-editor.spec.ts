import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { Person, SplitShare } from '@financeiro/shared';
import { equalShares, SplitEditor, sharesProblem } from './split-editor';

const person = (id: string, name: string): Person => ({
  id,
  name,
  document: null,
  pixKey: null,
  notes: null,
  archived: false,
  updatedAt: 'v1',
});

describe('SplitEditor', () => {
  it('divide igualmente; o centavo que sobra fica com o casal (G24)', () => {
    expect(equalShares(10_000, ['pai', 'mae'])).toEqual([
      { personId: 'pai', expectedAmountCents: 3_333 },
      { personId: 'mae', expectedAmountCents: 3_333 },
    ]);
  });

  it('aponta o que está errado no rateio', () => {
    expect(sharesProblem(10_000, [])).toBeNull();
    expect(sharesProblem(10_000, [{ personId: '', expectedAmountCents: 100 }])).toMatch(/pessoa/);
    expect(
      sharesProblem(10_000, [
        { personId: 'pai', expectedAmountCents: 100 },
        { personId: 'pai', expectedAmountCents: 100 },
      ]),
    ).toMatch(/uma vez/);
    expect(sharesProblem(10_000, [{ personId: 'pai', expectedAmountCents: 10_001 }])).toMatch(
      /passam/,
    );
  });

  describe('componente', () => {
    let fixture: ComponentFixture<SplitEditor>;
    let emitted: SplitShare[][];

    beforeEach(async () => {
      emitted = [];
      TestBed.configureTestingModule({ imports: [SplitEditor] });
      fixture = TestBed.createComponent(SplitEditor);
      fixture.componentRef.setInput('amountCents', 90_000);
      fixture.componentRef.setInput('people', [person('pai', 'Pai'), person('mae', 'Mãe')]);
      fixture.componentInstance.sharesChange.subscribe((shares) => emitted.push(shares));
      await fixture.whenStable();
    });

    const button = (label: string) =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === label,
      )!;

    it('começa com uma parte de metade e mostra a parte do casal', async () => {
      button('Dividir com pessoas').click();
      expect(emitted.at(-1)).toEqual([{ personId: '', expectedAmountCents: 45_000 }]);

      fixture.componentRef.setInput('shares', [
        { personId: 'pai', expectedAmountCents: 30_000 },
        { personId: 'mae', expectedAmountCents: 30_000 },
      ]);
      await fixture.whenStable();
      expect((fixture.nativeElement as HTMLElement).textContent).toMatch(/Casal:\s*R\$\s*300,00/);

      button('Dividir igualmente').click();
      expect(emitted.at(-1)).toEqual([
        { personId: 'pai', expectedAmountCents: 30_000 },
        { personId: 'mae', expectedAmountCents: 30_000 },
      ]);
    });
  });
});
