import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  type Account,
  type AllowanceSummary,
  type SaveAllowanceBody,
  BudgetMode,
  BudgetScope,
  type BudgetMonth,
  BudgetSource,
  type Category,
  type Commitment,
  type CommitmentOccurrence,
  type CreateCommitmentBody,
  type DismissOccurrenceSuggestionBody,
  type OccurrenceSuggestion,
  type ReopenOccurrenceBody,
  type SafeUser,
  type SaveBudgetLineBody,
  type SaveBudgetOverrideBody,
  type SetBudgetModeBody,
  type SettleOccurrenceBody,
  type SkipOccurrenceBody,
  type Transaction,
  type UpdateCommitmentBody,
  type UpdateOccurrenceBody,
} from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { IPlanningApi } from '../../data/i.planning.api';
import { BudgetStore } from '../../state/budget.store';
import { BudgetMonthPage } from './budget-month';

const unused = (): never => {
  throw new Error('não usado');
};

class FakeBudgetApi extends IPlanningApi {
  public readonly lines: SaveBudgetLineBody[] = [];
  public readonly modes: SetBudgetModeBody[] = [];
  public budget: BudgetMonth = {
    referenceMonth: '2026-11-01',
    mode: BudgetMode.NORMAL,
    scope: BudgetScope.TOTAL,
    unclassifiedCents: 5_000,
    totals: {
      budgetedCents: 0,
      realizedCents: 48_000,
      pendingCents: 20_000,
      budgetedRealizedCents: 0,
      budgetedPendingCents: 0,
    },
    incomes: [],
    categories: [
      {
        categoryId: 'cat-food',
        name: 'Alimentação',
        isAllowance: false,
        source: BudgetSource.NONE,
        budgetedCents: null,
        amountCents: null,
        emergencyAmountCents: null,
        realizedCents: 40_000,
        pendingCents: 20_000,
        pendingToInformCount: 0,
        benefitRealizedCents: 0,
        cutCents: 0,
        balanceCents: null,
        subcategories: [{ subcategoryId: 'sub-market', name: 'Mercado', realizedCents: 40_000 }],
      },
      {
        categoryId: 'cat-allow',
        name: 'Mesada',
        isAllowance: true,
        source: BudgetSource.NONE,
        budgetedCents: null,
        amountCents: null,
        emergencyAmountCents: null,
        realizedCents: 8_000,
        pendingCents: 0,
        pendingToInformCount: 0,
        benefitRealizedCents: 0,
        cutCents: 0,
        balanceCents: null,
        subcategories: [{ subcategoryId: null, name: 'Mesada — Josy', realizedCents: 8_000 }],
      },
    ],
  };

  public getBudget(_month: string): Observable<BudgetMonth> {
    return of(this.budget);
  }

  public setBudgetMode(_month: string, body: SetBudgetModeBody): Observable<void> {
    this.modes.push(body);
    return of(undefined);
  }

  public saveBudgetLine(body: SaveBudgetLineBody): Observable<void> {
    this.lines.push(body);
    return of(undefined);
  }

  public saveBudgetOverride(_m: string, _c: string, _b: SaveBudgetOverrideBody): Observable<void> {
    return unused();
  }

  public deleteBudgetOverride(_month: string, _categoryId: string): Observable<void> {
    return unused();
  }

  public listCommitments(): Observable<Commitment[]> {
    return unused();
  }

  public createCommitment(_body: CreateCommitmentBody): Observable<Commitment> {
    return unused();
  }

  public updateCommitment(_id: string, _body: UpdateCommitmentBody): Observable<Commitment> {
    return unused();
  }

  public listOccurrences(_month: string): Observable<CommitmentOccurrence[]> {
    return unused();
  }

  public updateOccurrence(_id: string, _b: UpdateOccurrenceBody): Observable<CommitmentOccurrence> {
    return unused();
  }

  public settle(_id: string, _b: SettleOccurrenceBody): Observable<CommitmentOccurrence> {
    return unused();
  }

  public skip(_id: string, _b: SkipOccurrenceBody): Observable<CommitmentOccurrence> {
    return unused();
  }

  public reopen(_id: string, _b: ReopenOccurrenceBody): Observable<CommitmentOccurrence> {
    return unused();
  }

  public candidates(_id: string): Observable<Transaction[]> {
    return unused();
  }

  public listSuggestions(): Observable<OccurrenceSuggestion[]> {
    return unused();
  }

  public dismissSuggestion(_body: DismissOccurrenceSuggestionBody): Observable<void> {
    return unused();
  }

  public getAllowanceSummary(_month: string): Observable<AllowanceSummary> {
    throw new Error('não usado');
  }

  public saveAllowance(_body: SaveAllowanceBody): Observable<void> {
    throw new Error('não usado');
  }

  public listAccounts(): Observable<Account[]> {
    return unused();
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
    return unused();
  }

  public listUsers(): Observable<SafeUser[]> {
    return unused();
  }
}

describe('BudgetMonthPage', () => {
  let api: FakeBudgetApi;
  let fixture: ComponentFixture<BudgetMonthPage>;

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
    api = new FakeBudgetApi();
    TestBed.configureTestingModule({
      imports: [BudgetMonthPage],
      providers: [provideRouter([]), BudgetStore, { provide: IPlanningApi, useValue: api }],
    });
    fixture = TestBed.createComponent(BudgetMonthPage);
    await settle();
  });

  it('mostra realizado e a pagar; a mesada do outro só como total', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toMatch(/R\$\s*400,00\s*gasto\s*\+\s*R\$\s*200,00\s*a pagar/);
    expect(text).toContain('sem orçamento');
    expect(text).toContain('vem das mesadas');
    expect(text).toContain('Mesada — Josy');
  });

  it('define o orçamento a partir do mês; o valor em emergência acompanha', async () => {
    button('Definir orçamento').click();
    await settle();
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'input[aria-label="Valor"]',
    )!;
    input.value = '1.500,00';
    input.dispatchEvent(new Event('input'));
    await settle();
    button('Salvar').click();
    await settle();

    expect(api.lines).toHaveLength(1);
    expect(api.lines[0]).toMatchObject({
      categoryId: 'cat-food',
      amountCents: 150_000,
      emergencyAmountCents: 150_000,
    });
  });

  it('troca o modo do mês', async () => {
    button('Emergência').click();
    await settle();
    expect(api.modes).toEqual([{ mode: BudgetMode.EMERGENCY }]);
  });
});
