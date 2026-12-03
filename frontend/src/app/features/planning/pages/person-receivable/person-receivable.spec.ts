import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  type Category,
  type CreateWriteOffBody,
  type PersonReceivableDetail,
  ReferenceMonth,
} from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { FATHER, FOOD } from '../../../../testing/fake-transactions.api';
import { IPlanningApi } from '../../data/i.planning.api';
import { ReceivablesStore } from '../../state/receivables.store';
import { PersonReceivablePage } from './person-receivable';

const DETAIL: PersonReceivableDetail = {
  receivable: {
    person: FATHER,
    expectedAmountCents: 30_000,
    receivedAmountCents: 10_000,
    writtenOffAmountCents: 0,
    creditAmountCents: 0,
    openAmountCents: 20_000,
  },
  openShares: [
    {
      splitShareId: 'parte',
      personId: FATHER.id,
      transactionId: 't',
      transactionItemId: 'i',
      subcategoryId: 'sub-market',
      transactionDate: '2026-11-10',
      description: 'Farmácia',
      subcategoryName: 'Mercado',
      expectedAmountCents: 30_000,
      receivedAmountCents: 10_000,
      writtenOffAmountCents: 0,
    },
  ],
  writeOffs: [],
  refunds: [],
};

/** Só o que a página usa; o resto da API não é chamado. */
function fakeApi(writeOffs: CreateWriteOffBody[]): IPlanningApi {
  const api: Partial<IPlanningApi> = {
    getReceivables: () => of({ people: [], totalOpenCents: 0 }),
    listCategories: (): Observable<Category[]> => of([FOOD]),
    getPersonReceivable: () => of(DETAIL),
    createWriteOff: (body: CreateWriteOffBody) => {
      writeOffs.push(body);
      return of({ ...DETAIL, openShares: [] });
    },
  };
  return api as IPlanningApi;
}

describe('PersonReceivablePage', () => {
  let fixture: ComponentFixture<PersonReceivablePage>;
  let writeOffs: CreateWriteOffBody[];

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  const button = (label: string) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === label,
    )!;

  beforeEach(async () => {
    writeOffs = [];
    TestBed.configureTestingModule({
      imports: [PersonReceivablePage],
      providers: [
        provideRouter([]),
        ReceivablesStore,
        { provide: IPlanningApi, useValue: fakeApi(writeOffs) },
      ],
    });
    fixture = TestBed.createComponent(PersonReceivablePage);
    fixture.componentRef.setInput('personId', FATHER.id);
    await settle();
  });

  it('dá baixa no que falta, na subcategoria do item e no mês atual', async () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Partes em aberto');

    button('Dar baixa').click();
    await settle();
    const groups = [...root.querySelectorAll('optgroup')].map((group) => [
      group.label,
      [...group.querySelectorAll('option')].map((option) => option.textContent?.trim()),
    ]);
    expect(groups).toEqual([['Alimentação', ['Mercado', 'Delivery']]]);
    button('Confirmar baixa').click();
    await settle();

    expect(writeOffs).toEqual([
      {
        splitShareId: 'parte',
        amountCents: 20_000,
        subcategoryId: 'sub-market',
        referenceMonth: ReferenceMonth.fromInstant(new Date()).toIsoDate(),
        reason: null,
      },
    ]);
    expect(root.textContent).toContain('Baixa registrada');
  });
});
