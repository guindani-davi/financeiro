import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type OpenShare, RefundLinkKind, TransactionType } from '@financeiro/shared';
import { Session } from '../../../../core/session/session';
import { SessionStore } from '../../../../core/session/session.store';
import {
  FakeTransactionsApi,
  FATHER,
  imported,
  ME,
} from '../../../../testing/fake-transactions.api';
import { ITransactionsApi } from '../../data/i.transactions.api';
import { TransactionsStore } from '../../state/transactions.store';
import { RefundLinks } from './refund-links';

const share = (id: string, date: string, expected: number, received = 0): OpenShare => ({
  splitShareId: id,
  personId: FATHER.id,
  transactionId: `t-${id}`,
  transactionItemId: `i-${id}`,
  subcategoryId: 'sub-market',
  transactionDate: date,
  description: `Farmácia ${id}`,
  subcategoryName: 'Remédios',
  expectedAmountCents: expected,
  receivedAmountCents: received,
  writtenOffAmountCents: 0,
});

describe('RefundLinks', () => {
  let api: FakeTransactionsApi;
  let fixture: ComponentFixture<RefundLinks>;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function render(id: string): Promise<HTMLElement> {
    fixture = TestBed.createComponent(RefundLinks);
    fixture.componentRef.setInput('transactionId', id);
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  const button = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll('button')].find((item) => item.textContent?.trim() === label)!;

  beforeEach(() => {
    api = new FakeTransactionsApi();
    api.stored.set('pix', imported('pix', TransactionType.REFUND, 50_000));
    api.stored.set('salario', imported('salario', TransactionType.INCOME, 50_000));
    api.openShares = [
      share('nova', '2026-11-10', 20_000),
      share('velha', '2026-10-01', 30_000, 10_000),
    ];
    TestBed.configureTestingModule({
      imports: [RefundLinks],
      providers: [
        provideRouter([]),
        TransactionsStore,
        { provide: ITransactionsApi, useValue: api },
      ],
    });
    TestBed.inject(SessionStore).start(new Session('token', new Date('2026-12-01'), ME));
  });

  it('quita as partes da pessoa das mais antigas e põe o excedente como crédito', async () => {
    const root = await render('pix');
    const person = root.querySelector<HTMLSelectElement>('select[aria-label="Pessoa"]')!;
    person.value = FATHER.id;
    person.dispatchEvent(new Event('change'));
    await settle();

    button(root, 'Quitar das mais antigas').click();
    await settle();
    expect(root.textContent).toMatch(/falta\s*R\$\s*100,00/);

    button(root, `Crédito de ${FATHER.name}`).click();
    await settle();
    button(root, 'Salvar distribuição').click();
    await settle();

    expect(api.savedRefundLinks[0]).toEqual({
      id: 'pix',
      body: {
        links: [
          expect.objectContaining({
            kind: RefundLinkKind.SHARE,
            splitShareId: 'velha',
            amountCents: 20_000,
          }),
          expect.objectContaining({
            kind: RefundLinkKind.SHARE,
            splitShareId: 'nova',
            amountCents: 20_000,
          }),
          expect.objectContaining({
            kind: RefundLinkKind.CREDIT,
            personId: FATHER.id,
            amountCents: 10_000,
          }),
        ],
        updatedAt: 'v-pix',
      },
    });
    expect(root.textContent).toContain('Distribuição salva.');
  });

  it('receita importada pode virar reembolso', async () => {
    const root = await render('salario');
    expect(root.textContent).toContain('Só um reembolso tem vínculos');
    button(root, 'Tratar como reembolso').click();
    await settle();
    expect(api.reviewed[0]).toEqual({
      id: 'salario',
      body: expect.objectContaining({ type: TransactionType.REFUND, items: [] }),
    });
  });
});
