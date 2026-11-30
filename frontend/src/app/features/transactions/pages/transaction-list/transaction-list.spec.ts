import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session } from '../../../../core/session/session';
import { SessionStore } from '../../../../core/session/session.store';
import { FakeTransactionsApi, ME } from '../../../../testing/fake-transactions.api';
import { ITransactionsApi } from '../../data/i.transactions.api';
import { TransactionsStore } from '../../state/transactions.store';
import { TransactionList } from './transaction-list';

describe('TransactionList', () => {
  let api: FakeTransactionsApi;
  let fixture: ComponentFixture<TransactionList>;
  const settle = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    api = new FakeTransactionsApi();
    TestBed.configureTestingModule({
      imports: [TransactionList],
      providers: [
        provideRouter([]),
        TransactionsStore,
        { provide: ITransactionsApi, useValue: api },
      ],
    });
    TestBed.inject(SessionStore).start(new Session('token', new Date('2026-12-01'), ME));
    fixture = TestBed.createComponent(TransactionList);
    await settle();
  });

  it('Exportar CSV baixa o arquivo com os filtros da lista (UC-62)', async () => {
    const created: Blob[] = [];
    const clicked: string[] = [];
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = (blob: Blob) => {
      created.push(blob);
      return 'blob:csv';
    };
    URL.revokeObjectURL = () => undefined;
    const originalClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      clicked.push(this.download);
    };
    try {
      const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
        (candidate) => candidate.textContent?.trim() === 'Exportar CSV',
      )!;
      button.click();
      await settle();
      const month = TestBed.inject(TransactionsStore).filters().referenceMonth.toIsoDate();
      expect(api.exported).toEqual([{ referenceMonth: month }]);
      expect(created).toHaveLength(1);
      expect(clicked).toEqual([`lancamentos-${month.slice(0, 7)}.csv`]);
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      HTMLAnchorElement.prototype.click = originalClick;
    }
  });
});
