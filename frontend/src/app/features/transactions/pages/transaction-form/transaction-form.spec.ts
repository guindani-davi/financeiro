import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  AdjustmentDirection,
  CardCompetence,
  CategoryKind,
  CommitmentAmountType,
  OccurrenceDisplayStatus,
  OccurrenceStatus,
  TransactionType,
} from '@financeiro/shared';
import { CardCompetenceService } from '../../../../core/preferences/card-competence.service';
import { Session } from '../../../../core/session/session';
import { SessionStore } from '../../../../core/session/session.store';
import {
  FakeTransactionsApi,
  sampleTransaction,
  ME,
  MY_ACCOUNT,
  MY_CARD,
  PARTNER_ACCOUNT,
  SHARED_ACCOUNT,
} from '../../../../testing/fake-transactions.api';
import { ITransactionsApi } from '../../data/i.transactions.api';
import { TransactionsStore } from '../../state/transactions.store';
import { TransactionForm } from './transaction-form';

type Fixture = ComponentFixture<TransactionForm>;

function element(fixture: Fixture): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function setValue(fixture: Fixture, selector: string, value: string): void {
  const field = element(fixture).querySelector<HTMLInputElement | HTMLSelectElement>(selector);
  if (!field) throw new Error(`campo ${selector} não encontrado`);
  field.value = value;
  field.dispatchEvent(new Event('input'));
  field.dispatchEvent(new Event('change'));
  field.dispatchEvent(new Event('blur'));
}

function options(fixture: Fixture, selector: string): string[] {
  return [...element(fixture).querySelectorAll<HTMLOptionElement>(`${selector} option`)].map(
    (option) => option.value,
  );
}

const groupsOf = (root: HTMLElement, selector: string) =>
  [...root.querySelectorAll<HTMLOptGroupElement>(`${selector} optgroup`)].map((group) => [
    group.label,
    [...group.querySelectorAll('option')].map((option) => option.textContent?.trim()),
  ]);

async function submit(fixture: Fixture): Promise<void> {
  element(fixture).querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
  await fixture.whenStable();
}

function clickButton(fixture: Fixture, text: string): void {
  const button = [...element(fixture).querySelectorAll<HTMLButtonElement>('button')].find(
    (candidate) => candidate.textContent?.trim() === text,
  );
  if (!button) throw new Error(`botão "${text}" não encontrado`);
  button.click();
}

describe('TransactionForm', () => {
  let api: FakeTransactionsApi;
  let fixture: Fixture;

  beforeEach(async () => {
    api = new FakeTransactionsApi();
    TestBed.configureTestingModule({
      imports: [TransactionForm],
      providers: [
        provideRouter([]),
        TransactionsStore,
        { provide: ITransactionsApi, useValue: api },
        {
          provide: CardCompetenceService,
          useValue: {
            mode: signal(CardCompetence.MONTH_BEFORE_DUE),
            load: () => Promise.resolve(),
          },
        },
      ],
    });
    TestBed.inject(SessionStore).start(new Session('token', new Date('2026-12-01'), ME));
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(TransactionForm);
    await fixture.whenStable();
  });

  it('oferece só as contas em que o usuário pode lançar (dele e do casal)', () => {
    const accounts = options(fixture, '#account');
    expect(accounts).toContain(MY_ACCOUNT.id);
    expect(accounts).toContain(SHARED_ACCOUNT.id);
    expect(accounts).not.toContain(PARTNER_ACCOUNT.id);
  });

  it('agrupa as contas por dono, só com o apelido em cada opção', () => {
    expect(groupsOf(element(fixture), '#account')).toEqual([
      ['Davi', [MY_ACCOUNT.nickname, MY_CARD.nickname]],
      ['Casal', [SHARED_ACCOUNT.nickname]],
    ]);
  });

  it('lança uma despesa dividida em dois itens, com a mesada privada', async () => {
    setValue(fixture, '#account', MY_ACCOUNT.id);
    setValue(fixture, '#amount', '150,00');
    setValue(fixture, '#description', 'Mercado do mês');
    setValue(fixture, '#date', '2026-11-10');
    await fixture.whenStable();

    setValue(fixture, '[aria-label="Subcategoria do item 1"]', 'sub-market');
    setValue(fixture, '#item-amount-0', '100,00');
    clickButton(fixture, 'Dividir em mais um item');
    await fixture.whenStable();

    expect(options(fixture, '[aria-label="Subcategoria do item 2"]')).toContain('sub-allowance');
    setValue(fixture, '[aria-label="Subcategoria do item 2"]', 'sub-allowance');
    await submit(fixture);

    expect(api.created).toEqual([
      {
        accountId: MY_ACCOUNT.id,
        type: TransactionType.EXPENSE,
        transactionDate: '2026-11-10',
        referenceMonth: '2026-11-01',
        amountCents: 15_000,
        description: 'Mercado do mês',
        items: [
          { subcategoryId: 'sub-market', amountCents: 10_000, notes: null, shares: [] },
          { subcategoryId: 'sub-allowance', amountCents: 5_000, notes: null, shares: [] },
        ],
      },
    ]);
  });

  it('agrupa as subcategorias pela categoria, sem repetir o nome dela em cada linha', async () => {
    setValue(fixture, '#account', MY_ACCOUNT.id);
    await fixture.whenStable();
    const groups = [
      ...element(fixture).querySelectorAll<HTMLOptGroupElement>(
        '[aria-label="Subcategoria do item 1"] optgroup',
      ),
    ].map((group) => [
      group.label,
      [...group.querySelectorAll('option')].map((option) => option.textContent?.trim()),
    ]);
    expect(groups).toEqual([
      ['Alimentação', ['Mercado', 'Delivery']],
      ['Mesada', ['Mesada básica (privada)']],
    ]);
  });

  it('não oferece subcategoria privada em conta do casal', async () => {
    setValue(fixture, '#account', SHARED_ACCOUNT.id);
    await fixture.whenStable();
    const subcategories = options(fixture, '[aria-label="Subcategoria do item 1"]');
    expect(subcategories).toContain('sub-market');
    expect(subcategories).not.toContain('sub-allowance');
  });

  it('não envia quando a soma dos itens não bate com o valor', async () => {
    setValue(fixture, '#account', MY_ACCOUNT.id);
    setValue(fixture, '#amount', '100,00');
    setValue(fixture, '#description', 'Compras');
    await fixture.whenStable();
    setValue(fixture, '[aria-label="Subcategoria do item 1"]', 'sub-market');
    clickButton(fixture, 'Dividir em mais um item');
    await fixture.whenStable();
    setValue(fixture, '[aria-label="Subcategoria do item 2"]', 'sub-delivery');
    setValue(fixture, '#item-amount-1', '10,00');
    await submit(fixture);

    expect(api.created).toHaveLength(0);
    expect(element(fixture).textContent).toContain(
      'A soma dos itens precisa ser igual ao valor da transação',
    );
  });

  it('ajuste: sem itens e com o sentido escolhido', async () => {
    clickButton(fixture, 'Ajuste');
    await fixture.whenStable();
    setValue(fixture, '#account', SHARED_ACCOUNT.id);
    setValue(fixture, '#amount', '12,34');
    setValue(fixture, '#description', 'Correção');
    const decrease = element(fixture).querySelectorAll<HTMLInputElement>('input[type="radio"]')[1];
    decrease?.click();
    await submit(fixture);

    expect(api.created[0]).toMatchObject({
      type: TransactionType.ADJUSTMENT,
      amountCents: 1_234,
      adjustmentDirection: AdjustmentDirection.DECREASE,
      items: [],
    });
  });

  it('depois de salvar, pergunta se a despesa paga a conta da casa do mês (UC-32)', async () => {
    api.occurrenceSuggestions = [
      {
        occurrence: {
          id: 'o-mercado',
          commitmentId: 'c-mercado',
          name: 'Mercado do mês',
          kind: CategoryKind.EXPENSE,
          subcategoryId: 'sub-market',
          amountType: CommitmentAmountType.FIXED,
          payerId: null,
          isEssential: true,
          referenceMonth: '2026-11-01',
          dueDate: '2026-11-10',
          expectedAmountCents: 15_000,
          isAmountManual: false,
          status: OccurrenceStatus.EXPECTED,
          displayStatus: OccurrenceDisplayStatus.EXPECTED,
          notes: null,
          transaction: null,
          updatedAt: 'v-o',
        },
        transaction: sampleTransaction('tx-1', TransactionType.EXPENSE, -15_000),
      },
    ];
    const navigate = TestBed.inject(Router).navigateByUrl as unknown as ReturnType<typeof vi.fn>;
    setValue(fixture, '#account', MY_ACCOUNT.id);
    setValue(fixture, '#amount', '150,00');
    setValue(fixture, '#description', 'Mercado');
    setValue(fixture, '#date', '2026-11-10');
    await fixture.whenStable();
    setValue(fixture, '[aria-label="Subcategoria do item 1"]', 'sub-market');
    await submit(fixture);

    expect(element(fixture).textContent).toContain('Ele paga uma conta da casa?');
    expect(element(fixture).textContent).toContain('Mercado do mês');
    expect(navigate).not.toHaveBeenCalled();

    clickButton(fixture, 'Sim, paga esta conta');
    await fixture.whenStable();
    expect(api.settledOccurrences).toEqual([
      { occurrenceId: 'o-mercado', body: { transactionId: 'tx-1', updatedAt: 'v-o' } },
    ]);
    expect(navigate).toHaveBeenCalledWith('/transactions');
  });

  it('no cartão: competência da fatura e compra parcelada', async () => {
    setValue(fixture, '#account', MY_CARD.id);
    setValue(fixture, '#date', '2026-11-20');
    await fixture.whenStable();
    // Fecha dia 3 e vence dia 10: compra do dia 20 entra na fatura de dezembro.
    expect(element(fixture).querySelector<HTMLInputElement>('#month')?.value).toBe('2026-12');
    // No cartão o campo é a fatura; a dica diz o vencimento e o mês em que a compra conta.
    expect(element(fixture).querySelector('label[for="month"]')?.textContent?.trim()).toBe(
      'Fatura',
    );
    expect(element(fixture).querySelector('#month-hint')?.textContent?.trim()).toBe(
      'Vence em 10/12 · conta em novembro',
    );
    setValue(fixture, '#amount', '100,00');
    setValue(fixture, '#description', 'Geladeira');
    setValue(fixture, '[aria-label="Subcategoria do item 1"]', 'sub-market');
    setValue(fixture, '#installments', '3');
    await fixture.whenStable();
    expect(element(fixture).textContent).toContain('3× de R$');
    await submit(fixture);

    expect(api.created[0]).toMatchObject({
      accountId: MY_CARD.id,
      referenceMonth: '2026-12-01',
      billMonth: '2026-12-01',
      amountCents: 10_000,
      installmentCount: 3,
    });
  });
});
