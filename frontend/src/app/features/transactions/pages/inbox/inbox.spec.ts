import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  CategoryKind,
  CommitmentAmountType,
  MatchKind,
  OccurrenceDisplayStatus,
  OccurrenceStatus,
  RefundLinkKind,
  RefundSuggestionKind,
  TransactionType,
} from '@financeiro/shared';
import { Session } from '../../../../core/session/session';
import { SessionStore } from '../../../../core/session/session.store';
import { FakeTransactionsApi, imported, ME } from '../../../../testing/fake-transactions.api';
import { ITransactionsApi } from '../../data/i.transactions.api';
import { TransactionsStore } from '../../state/transactions.store';
import { Inbox } from './inbox';

describe('Inbox', () => {
  let api: FakeTransactionsApi;
  let fixture: ComponentFixture<Inbox>;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function render(): Promise<HTMLElement> {
    fixture = TestBed.createComponent(Inbox);
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  function check(root: HTMLElement, label: string): void {
    root.querySelector<HTMLInputElement>(`input[aria-label="Selecionar ${label}"]`)!.click();
  }

  beforeEach(() => {
    api = new FakeTransactionsApi();
    for (const transaction of [
      imported('m1', TransactionType.EXPENSE, -5_000),
      imported('m2', TransactionType.EXPENSE, -3_000),
      imported('p1', TransactionType.INCOME, 20_000),
      imported('f1', TransactionType.CARD_BILL_PAYMENT, -50_000),
    ]) {
      api.stored.set(transaction.id, transaction);
    }
    TestBed.configureTestingModule({
      imports: [Inbox],
      providers: [
        provideRouter([]),
        TransactionsStore,
        { provide: ITransactionsApi, useValue: api },
      ],
    });
    TestBed.inject(SessionStore).start(new Session('token', new Date('2026-12-01'), ME));
  });

  it('lista as pendentes e classifica várias despesas de uma vez', async () => {
    const root = await render();
    expect(root.textContent).toContain('4 pendentes');
    expect(root.querySelectorAll('li input[type="checkbox"]')).toHaveLength(4);

    check(root, 'BANCO m1');
    check(root, 'BANCO m2');
    await settle();
    const select = root.querySelector<HTMLSelectElement>(
      'select[aria-label="Subcategoria para os selecionados"]',
    )!;
    const options = [...select.options].map((option) => option.textContent?.trim());
    expect(options).toContain('Alimentação › Mercado');
    expect(options).toContain('Mesada › Mesada básica');
    expect(options).not.toContain('Salário › Salário Davi');

    select.value = 'sub-market';
    select.dispatchEvent(new Event('change'));
    await settle();
    root.querySelector<HTMLButtonElement>('button.btn-primary')!.click();
    await settle();

    expect(api.batches).toEqual([
      {
        transactions: [
          { id: 'm1', updatedAt: 'v-m1' },
          { id: 'm2', updatedAt: 'v-m2' },
        ],
        subcategoryId: 'sub-market',
      },
    ]);
    expect(root.textContent).toContain('2 lançamentos revisados.');
  });

  it('não mistura tipos no lote; confirma os que não levam itens', async () => {
    const root = await render();
    check(root, 'BANCO m1');
    check(root, 'BANCO p1');
    await settle();
    expect(root.textContent).toContain('selecione só despesas, só receitas ou só os outros tipos');

    check(root, 'BANCO m1');
    check(root, 'BANCO p1');
    check(root, 'BANCO f1');
    await settle();
    const confirm = [...root.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Confirmar tipo e revisar',
    )!;
    confirm.click();
    await settle();
    expect(api.batches).toEqual([
      { transactions: [{ id: 'f1', updatedAt: 'v-f1' }], subcategoryId: null },
    ]);
  });

  it('mostra as sugestões de casamento e aceita', async () => {
    api.suggestions = [
      {
        kind: MatchKind.MANUAL_DUPLICATE,
        first: imported('m1', TransactionType.EXPENSE, -5_000),
        second: imported('manual', TransactionType.EXPENSE, -5_000),
      },
    ];
    const root = await render();
    expect(root.textContent).toContain('Já lançado à mão');
    expect(root.textContent).toContain('herda subcategorias');

    const accept = [...root.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Aceitar',
    )!;
    accept.click();
    await settle();
    expect(api.accepted).toEqual([
      {
        kind: MatchKind.MANUAL_DUPLICATE,
        firstId: 'm1',
        secondId: 'manual',
        firstUpdatedAt: 'v-m1',
        secondUpdatedAt: 'v-manual',
      },
    ]);
    expect(root.textContent).toContain('Sugestão aceita.');
    expect(root.textContent).not.toContain('Já lançado à mão');
  });

  it('sugere pagar uma conta da casa com o lançamento', async () => {
    api.occurrenceSuggestions = [
      {
        occurrence: {
          id: 'o-light',
          commitmentId: 'c-light',
          name: 'Conta de luz',
          kind: CategoryKind.EXPENSE,
          subcategoryId: 'sub-light',
          amountType: CommitmentAmountType.FIXED,
          payerId: null,
          isEssential: true,
          referenceMonth: '2026-11-01',
          dueDate: '2026-11-20',
          expectedAmountCents: 5_000,
          isAmountManual: false,
          status: OccurrenceStatus.EXPECTED,
          displayStatus: OccurrenceDisplayStatus.EXPECTED,
          notes: null,
          transaction: null,
          updatedAt: 'v-o',
        },
        transaction: imported('m1', TransactionType.EXPENSE, -5_000),
      },
    ];
    const root = await render();
    expect(root.textContent).toContain('Contas da casa');
    expect(root.textContent).toContain('Conta de luz');

    const accept = [...root.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Aceitar',
    )!;
    accept.click();
    await settle();
    expect(api.settledOccurrences).toEqual([
      { occurrenceId: 'o-light', body: { transactionId: 'm1', updatedAt: 'v-o' } },
    ]);
    expect(root.textContent).toContain('ficou paga');
  });

  it('sugere o reembolso de uma pessoa e aceita', async () => {
    const pix = imported('pix', TransactionType.INCOME, 30_000);
    api.stored.set(pix.id, pix);
    api.refundSuggestions = [
      {
        kind: RefundSuggestionKind.PERSON,
        refund: pix,
        targetKey: 'person:pai',
        targetLabel: 'Pai',
        links: [
          {
            kind: RefundLinkKind.SHARE,
            amountCents: 30_000,
            splitShareId: 'parte',
            transactionItemId: null,
            personId: null,
            incomeSubcategoryId: null,
          },
        ],
      },
    ];
    const root = await render();
    expect(root.textContent).toMatch(/De Pai: quita 1 parte em aberto \(R\$\s*300,00\)/);

    const section = root.querySelector('section[aria-labelledby="refunds-title"]')!;
    [...section.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'Aceitar')!
      .click();
    await settle();
    expect(api.acceptedRefundSuggestions).toEqual([
      { refundId: 'pix', targetKey: 'person:pai', updatedAt: 'v-pix' },
    ]);
    expect(root.textContent).toContain('Reembolso vinculado.');
  });
});
