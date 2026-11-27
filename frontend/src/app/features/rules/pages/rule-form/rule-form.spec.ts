import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  type Account,
  type ApplyRulesResponse,
  type Category,
  type Commitment,
  type CreateRuleBody,
  type Rule,
  RuleDirection,
  TransactionType,
  type UpdateRuleBody,
} from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { FOOD, MY_ACCOUNT, SALARY } from '../../../../testing/fake-transactions.api';
import { IRulesApi } from '../../data/i.rules.api';
import { RulesStore } from '../../state/rules.store';
import { RuleForm } from './rule-form';

class FakeRulesApi extends IRulesApi {
  public readonly created: CreateRuleBody[] = [];

  public list(): Observable<Rule[]> {
    return of([]);
  }

  public create(body: CreateRuleBody): Observable<Rule> {
    this.created.push(body);
    return of({ ...body, id: 'r1', ownerId: 'me', isPrivate: false, updatedAt: 'v1' });
  }

  public update(_id: string, _body: UpdateRuleBody): Observable<Rule> {
    throw new Error('não usado');
  }

  public apply(): Observable<ApplyRulesResponse> {
    return of({ classified: 0, reviewed: 0 });
  }

  public listAccounts(): Observable<Account[]> {
    return of([MY_ACCOUNT]);
  }

  public listCategories(): Observable<Category[]> {
    return of([FOOD, SALARY]);
  }

  public listCommitments(): Observable<Commitment[]> {
    return of([]);
  }
}

describe('RuleForm', () => {
  let api: FakeRulesApi;
  let fixture: ComponentFixture<RuleForm>;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  beforeEach(() => {
    api = new FakeRulesApi();
    TestBed.configureTestingModule({
      imports: [RuleForm],
      providers: [provideRouter([]), RulesStore, { provide: IRulesApi, useValue: api }],
    });
  });

  it('cria a regra a partir de uma transação, já preenchida', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(RuleForm);
    fixture.componentRef.setInput('description', 'IFOOD *Pizzaria');
    fixture.componentRef.setInput('accountId', MY_ACCOUNT.id);
    fixture.componentRef.setInput('direction', 'out');
    fixture.componentRef.setInput('providerCategory', 'Food delivery');
    fixture.componentRef.setInput('type', TransactionType.EXPENSE);
    fixture.componentRef.setInput('subcategoryId', 'sub-delivery');
    await settle();
    const root = fixture.nativeElement as HTMLElement;

    // Despesa: só subcategorias de despesa.
    const options = [...root.querySelectorAll('option')].map((option) =>
      option.textContent?.trim(),
    );
    expect(options).toContain('Alimentação › Delivery');
    expect(options).not.toContain('Salário › Salário Davi');

    // Encurta o texto para casar com outras compras do mesmo app.
    const text = root.querySelector<HTMLInputElement>('input[placeholder="ex.: ifood"]')!;
    text.value = 'ifood';
    text.dispatchEvent(new Event('input'));
    await settle();
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle();

    expect(api.created).toEqual([
      {
        name: 'IFOOD *Pizzaria',
        priority: 100,
        isActive: true,
        conditions: {
          accountId: MY_ACCOUNT.id,
          descriptionContains: 'ifood',
          providerCategory: 'Food delivery',
          counterpartyDocument: null,
          direction: RuleDirection.OUT,
          minAmountCents: null,
          maxAmountCents: null,
        },
        actions: {
          type: TransactionType.EXPENSE,
          subcategoryId: 'sub-delivery',
          markReviewed: true,
          commitmentId: null,
        },
      },
    ]);
    expect(navigate).toHaveBeenCalledWith('/settings/rules');
  });
});
