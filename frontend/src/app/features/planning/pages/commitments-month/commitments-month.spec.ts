import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  type Account,
  type AllowanceSummary,
  type SaveAllowanceBody,
  type BudgetMonth,
  type SaveBudgetLineBody,
  type SaveBudgetOverrideBody,
  type SetBudgetModeBody,
  type Category,
  CategoryKind,
  type Commitment,
  CommitmentAmountType,
  type CommitmentOccurrence,
  type CreateCommitmentBody,
  type DismissOccurrenceSuggestionBody,
  type OccurrenceSuggestion,
  OccurrenceDisplayStatus,
  OccurrenceStatus,
  type ReopenOccurrenceBody,
  type SafeUser,
  type SettleOccurrenceBody,
  type SkipOccurrenceBody,
  type Transaction,
  type UpdateCommitmentBody,
  type UpdateOccurrenceBody,
} from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { FOOD, ME, MY_ACCOUNT, sampleTransaction } from '../../../../testing/fake-transactions.api';
import { IPlanningApi } from '../../data/i.planning.api';
import { CommitmentsStore } from '../../state/commitments.store';
import { CommitmentsMonth } from './commitments-month';

const occurrence = (overrides: Partial<CommitmentOccurrence>): CommitmentOccurrence => ({
  id: 'o1',
  commitmentId: 'c1',
  name: 'Mercado do mês',
  kind: CategoryKind.EXPENSE,
  subcategoryId: 'sub-market',
  amountType: CommitmentAmountType.FIXED,
  payerId: null,
  isEssential: true,
  referenceMonth: '2026-11-01',
  dueDate: '2026-11-10',
  expectedAmountCents: 80_000,
  isAmountManual: false,
  status: OccurrenceStatus.EXPECTED,
  displayStatus: OccurrenceDisplayStatus.OVERDUE,
  notes: null,
  transaction: null,
  updatedAt: 'v1',
  ...overrides,
});

class FakePlanningApi extends IPlanningApi {
  public readonly settled: { id: string; body: SettleOccurrenceBody }[] = [];
  public occurrences: CommitmentOccurrence[] = [
    occurrence({}),
    occurrence({
      id: 'o2',
      commitmentId: 'c2',
      name: 'Delivery',
      subcategoryId: 'sub-delivery',
      expectedAmountCents: null,
      amountType: CommitmentAmountType.MONTHLY_INPUT,
      displayStatus: OccurrenceDisplayStatus.EXPECTED,
      dueDate: '2026-11-28',
    }),
  ];

  public listCommitments(): Observable<Commitment[]> {
    return of([]);
  }

  public createCommitment(_body: CreateCommitmentBody): Observable<Commitment> {
    throw new Error('não usado');
  }

  public updateCommitment(_id: string, _body: UpdateCommitmentBody): Observable<Commitment> {
    throw new Error('não usado');
  }

  public listOccurrences(_month: string): Observable<CommitmentOccurrence[]> {
    return of(this.occurrences);
  }

  public updateOccurrence(
    _id: string,
    _body: UpdateOccurrenceBody,
  ): Observable<CommitmentOccurrence> {
    throw new Error('não usado');
  }

  public settle(id: string, body: SettleOccurrenceBody): Observable<CommitmentOccurrence> {
    this.settled.push({ id, body });
    return of(occurrence({ status: OccurrenceStatus.SETTLED }));
  }

  public skip(_id: string, _body: SkipOccurrenceBody): Observable<CommitmentOccurrence> {
    throw new Error('não usado');
  }

  public reopen(_id: string, _body: ReopenOccurrenceBody): Observable<CommitmentOccurrence> {
    throw new Error('não usado');
  }

  public candidates(_id: string): Observable<Transaction[]> {
    return of([sampleTransaction('t-paid', 'expense' as Transaction['type'], -81_500)]);
  }

  public listSuggestions(): Observable<OccurrenceSuggestion[]> {
    return of([
      {
        occurrence: occurrence({}),
        transaction: sampleTransaction('t-suggested', 'expense' as Transaction['type'], -79_900),
      },
    ]);
  }

  public dismissSuggestion(_body: DismissOccurrenceSuggestionBody): Observable<void> {
    return of(undefined);
  }

  public getBudget(_month: string): Observable<BudgetMonth> {
    throw new Error('não usado');
  }

  public setBudgetMode(_month: string, _body: SetBudgetModeBody): Observable<void> {
    throw new Error('não usado');
  }

  public saveBudgetLine(_body: SaveBudgetLineBody): Observable<void> {
    throw new Error('não usado');
  }

  public saveBudgetOverride(
    _month: string,
    _categoryId: string,
    _body: SaveBudgetOverrideBody,
  ): Observable<void> {
    throw new Error('não usado');
  }

  public deleteBudgetOverride(_month: string, _categoryId: string): Observable<void> {
    throw new Error('não usado');
  }

  public getAllowanceSummary(_month: string): Observable<AllowanceSummary> {
    throw new Error('não usado');
  }

  public saveAllowance(_body: SaveAllowanceBody): Observable<void> {
    throw new Error('não usado');
  }

  public listAccounts(): Observable<Account[]> {
    return of([MY_ACCOUNT]);
  }

  public getReceivables(): never {
    throw new Error('não usado');
  }

  public getPersonReceivable(): never {
    throw new Error('não usado');
  }

  public createWriteOff(): never {
    throw new Error('não usado');
  }

  public undoWriteOff(): never {
    throw new Error('não usado');
  }

  public applyCredit(): never {
    throw new Error('não usado');
  }

  public listCategories(): Observable<Category[]> {
    return of([FOOD]);
  }

  public listUsers(): Observable<SafeUser[]> {
    return of([ME]);
  }
}

describe('CommitmentsMonth', () => {
  let api: FakePlanningApi;
  let fixture: ComponentFixture<CommitmentsMonth>;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    api = new FakePlanningApi();
    TestBed.configureTestingModule({
      imports: [CommitmentsMonth],
      providers: [provideRouter([]), CommitmentsStore, { provide: IPlanningApi, useValue: api }],
    });
    fixture = TestBed.createComponent(CommitmentsMonth);
    await settle();
  });

  it('mostra o mês com status, "a informar" e os totais', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Mercado do mês');
    expect(text).toContain('Atrasada');
    expect(text).toContain('a informar');
    expect(text).toMatch(/A pagar\s*R\$\s*800,00/);
  });

  it('aceita a sugestão de pagamento', async () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toMatch(/Sugestão:.*R\$\s*799,00/s);
    const accept = [...root.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Aceitar',
    )!;
    accept.click();
    await settle();

    expect(api.settled).toEqual([
      { id: 'o1', body: { transactionId: 't-suggested', updatedAt: 'v1' } },
    ]);
  });

  it('liga um lançamento à conta', async () => {
    const root = fixture.nativeElement as HTMLElement;
    const link = [...root.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Ligar pagamento',
    )!;
    link.click();
    await settle();

    expect(root.textContent).toMatch(/R\$\s*815,00/);
    const confirm = [...root.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Ligar',
    )!;
    confirm.click();
    await settle();

    expect(api.settled).toEqual([{ id: 'o1', body: { transactionId: 't-paid', updatedAt: 'v1' } }]);
  });
});
