import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AllowanceKind, type AllowanceSummary, type SaveAllowanceBody } from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { ReservesApi } from '../../../reserves/data/reserves.api';
import { IPlanningApi } from '../../data/i.planning.api';
import { AllowanceStore } from '../../state/allowance.store';
import { AllowanceMonthPage } from './allowance-month';

const SUMMARY: AllowanceSummary = {
  referenceMonth: '2026-11-01',
  isEmergency: false,
  people: [
    {
      userId: 'me',
      name: 'Davi',
      isViewer: true,
      basicCents: 50_000,
      extraCents: 20_000,
      allowanceCents: 70_000,
      spentCents: 80_000,
      remainingCents: -10_000,
      accumulatedCents: 15_000,
      bySubcategory: [{ subcategoryId: 's-basic', name: 'Mesada básica', spentCents: 80_000 }],
      allocations: [
        {
          id: 'al1',
          reserveId: 'r1',
          reserveName: 'Reserva de emergência',
          investmentMovementId: 'm1',
          amountCents: 5_000,
          allocatedOn: '2026-11-10',
        },
      ],
      history: [
        {
          referenceMonth: '2026-11-01',
          allowanceCents: 70_000,
          spentCents: 80_000,
          surplusCents: 0,
          allocatedCents: 5_000,
          accumulatedCents: 15_000,
        },
      ],
    },
    {
      userId: 'partner',
      name: 'Josy',
      isViewer: false,
      basicCents: 40_000,
      extraCents: 0,
      allowanceCents: 40_000,
      spentCents: 12_000,
      remainingCents: 28_000,
      accumulatedCents: 0,
      bySubcategory: [],
      allocations: [],
      history: [],
    },
  ],
};

/** Só o que a página usa; o resto da API não é chamado. */
function fakeApi(saved: SaveAllowanceBody[]): IPlanningApi {
  const api: Partial<IPlanningApi> = {
    getAllowanceSummary: (): Observable<AllowanceSummary> => of(SUMMARY),
    saveAllowance: (body: SaveAllowanceBody): Observable<void> => {
      saved.push(body);
      return of(undefined);
    },
  };
  return api as IPlanningApi;
}

describe('AllowanceMonthPage', () => {
  let fixture: ComponentFixture<AllowanceMonthPage>;
  let saved: SaveAllowanceBody[];

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    saved = [];
    TestBed.configureTestingModule({
      imports: [AllowanceMonthPage],
      providers: [
        provideRouter([]),
        AllowanceStore,
        { provide: IPlanningApi, useValue: fakeApi(saved) },
        { provide: ReservesApi, useValue: { allocationCandidates: () => of([]) } },
      ],
    });
    fixture = TestBed.createComponent(AllowanceMonthPage);
    await settle();
  });

  it('mostra a sua em detalhe e o estouro; da outra pessoa, só os totais', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('A sua mesada');
    expect(text).toMatch(/Estourou\s*R\$\s*100,00/);
    expect(text).toContain('Mesada básica');
    expect(text).toContain('Josy');
    expect(text).toMatch(/Falta gastar\s*R\$\s*280,00/);
  });

  it('mostra as suas destinações a reservas e o botão de destinar (UC-37)', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Destinado');
    expect(text).toMatch(/10\/11\/2026 · Reserva de emergência\s*R\$\s*50,00/);
    expect(text).toContain('Destinar a uma reserva');
    // A da outra pessoa não mostra destinação.
    expect(text.match(/Destinar a uma reserva/g)).toHaveLength(1);
  });

  it('altera os valores de qualquer um; grava só o que mudou', async () => {
    const root = fixture.nativeElement as HTMLElement;
    const editButtons = [...root.querySelectorAll('button')].filter(
      (button) => button.textContent?.trim() === 'Alterar valores',
    );
    editButtons[1]!.click(); // a da Josy
    await settle();
    const extra = root.querySelector<HTMLInputElement>('input[aria-label="Mesada extra"]')!;
    extra.value = '100,00';
    extra.dispatchEvent(new Event('input'));
    await settle();
    [...root.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'Salvar')!
      .click();
    await settle();

    expect(saved).toEqual([
      {
        userId: 'partner',
        kind: AllowanceKind.EXTRA,
        validFrom: expect.stringMatching(/-01$/),
        amountCents: 10_000,
      },
    ]);
  });
});
