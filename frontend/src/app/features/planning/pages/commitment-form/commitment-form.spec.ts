import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  CategoryKind,
  type Commitment,
  CommitmentAmountType,
  type UpdateCommitmentBody,
} from '@financeiro/shared';
import { of } from 'rxjs';
import { FOOD, ME } from '../../../../testing/fake-transactions.api';
import { IPlanningApi } from '../../data/i.planning.api';
import { CommitmentsStore } from '../../state/commitments.store';
import { CommitmentForm } from './commitment-form';

const COMMITMENT: Commitment = {
  id: 'c1',
  name: 'Internet',
  kind: CategoryKind.EXPENSE,
  subcategoryId: 'sub-market',
  dueDay: 10,
  amountType: CommitmentAmountType.FIXED,
  payerId: null,
  defaultAccountId: null,
  paymentMethod: null,
  isEssential: true,
  reminderDaysBefore: 3,
  startMonth: '2026-01-01',
  amounts: [{ validFrom: '2026-01-01', amountCents: 10_000 }],
  archived: false,
  updatedAt: '2026-11-01T00:00:00.000Z',
};

/** Só o que o formulário usa; o resto da API não é chamado. */
function fakeApi(updates: UpdateCommitmentBody[]): IPlanningApi {
  const api: Partial<IPlanningApi> = {
    listCommitments: () => of([COMMITMENT]),
    listOccurrences: () => of([]),
    listSuggestions: () => of([]),
    listAccounts: () => of([]),
    listCategories: () => of([FOOD]),
    listUsers: () => of([ME]),
    updateCommitment: (_id: string, body: UpdateCommitmentBody) => {
      updates.push(body);
      return of(COMMITMENT);
    },
  };
  return api as IPlanningApi;
}

describe('CommitmentForm (edição)', () => {
  let fixture: ComponentFixture<CommitmentForm>;
  let updates: UpdateCommitmentBody[];
  const root = () => fixture.nativeElement as HTMLElement;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  function setValue(field: HTMLInputElement, value: string): void {
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('change'));
    field.dispatchEvent(new Event('blur'));
  }

  beforeEach(async () => {
    updates = [];
    TestBed.configureTestingModule({
      imports: [CommitmentForm],
      providers: [
        provideRouter([]),
        CommitmentsStore,
        { provide: IPlanningApi, useValue: fakeApi(updates) },
      ],
    });
    fixture = TestBed.createComponent(CommitmentForm);
    fixture.componentRef.setInput('commitmentId', COMMITMENT.id);
    await settle();
  });

  it('avisa que o vencimento novo não muda as contas pagas e puladas', () => {
    expect(root().textContent).toContain('As pagas e as puladas ficam com a data que tinham');
  });

  it('sem novo valor, não mostra o mês e não manda valor novo', async () => {
    expect(root().querySelector('input[type="month"]')).toBeNull();
    expect(root().textContent).toContain('Informe o novo valor para escolher a partir de quando');

    root().querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle();
    expect(updates.map((body) => body.newAmount)).toEqual([null]);
  });

  it('com novo valor, manda o mês escolhido', async () => {
    setValue(root().querySelector<HTMLInputElement>('input[aria-label="Novo valor"]')!, '120,00');
    await settle();
    const month = root().querySelector<HTMLInputElement>('input[type="month"]');
    expect(month).not.toBeNull();
    setValue(month!, '2027-03');
    await settle();

    root().querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle();
    expect(updates.map((body) => body.newAmount)).toEqual([
      { validFrom: '2027-03-01', amountCents: 12_000 },
    ]);
  });
});
