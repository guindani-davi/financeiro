import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import {
  FakeTransactionsApi,
  MY_ACCOUNT,
  MY_BOX,
  MY_CARD,
  PARTNER_ACCOUNT,
  SHARED_ACCOUNT,
} from '../../../../testing/fake-transactions.api';
import { ITransactionsApi } from '../../data/i.transactions.api';
import { TransactionsStore } from '../../state/transactions.store';
import { TransferForm } from './transfer-form';

type Fixture = ComponentFixture<TransferForm>;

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

const groupsOf = (root: HTMLElement, selector: string) =>
  [...root.querySelectorAll<HTMLOptGroupElement>(`${selector} optgroup`)].map((group) => [
    group.label,
    [...group.querySelectorAll('option')].map((option) => option.textContent?.trim()),
  ]);

async function submit(fixture: Fixture): Promise<void> {
  element(fixture).querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
  await fixture.whenStable();
}

describe('TransferForm', () => {
  let api: FakeTransactionsApi;
  let fixture: Fixture;

  async function open(transferId?: string): Promise<void> {
    fixture = TestBed.createComponent(TransferForm);
    if (transferId) fixture.componentRef.setInput('transferId', transferId);
    await fixture.whenStable();
  }

  beforeEach(() => {
    api = new FakeTransactionsApi();
    TestBed.configureTestingModule({
      imports: [TransferForm],
      providers: [
        provideRouter([]),
        TransactionsStore,
        { provide: ITransactionsApi, useValue: api },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  it('oferece as contas de qualquer dono (um Pix para o outro é transferência)', async () => {
    await open();
    const options = [...element(fixture).querySelectorAll<HTMLOptionElement>('#to option')].map(
      (option) => option.value,
    );
    expect(options).toEqual(
      expect.arrayContaining([MY_ACCOUNT.id, SHARED_ACCOUNT.id, PARTNER_ACCOUNT.id]),
    );
  });

  it('agrupa as contas por dono, só com o apelido em cada opção', async () => {
    await open();
    expect(groupsOf(element(fixture), '#from')).toEqual([
      ['Davi', [MY_ACCOUNT.nickname, MY_CARD.nickname]],
      ['Josy', [PARTNER_ACCOUNT.nickname]],
      ['Casal', [SHARED_ACCOUNT.nickname]],
    ]);
  });

  it('registra a transferência', async () => {
    await open();
    setValue(fixture, '#from', MY_ACCOUNT.id);
    setValue(fixture, '#to', PARTNER_ACCOUNT.id);
    setValue(fixture, '#amount', '250,00');
    setValue(fixture, '#date', '2026-11-15');
    // A competência acompanha a data numa atualização de tela (como no navegador).
    await fixture.whenStable();
    await submit(fixture);

    expect(api.createdTransfers).toEqual([
      {
        fromAccountId: MY_ACCOUNT.id,
        toAccountId: PARTNER_ACCOUNT.id,
        amountCents: 25_000,
        transactionDate: '2026-11-15',
        referenceMonth: '2026-11-01',
        description: 'Transferência',
      },
    ]);
  });

  it('não deixa origem e destino iguais', async () => {
    await open();
    setValue(fixture, '#from', MY_ACCOUNT.id);
    setValue(fixture, '#to', MY_ACCOUNT.id);
    setValue(fixture, '#amount', '10,00');
    await submit(fixture);

    expect(api.createdTransfers).toHaveLength(0);
    expect(element(fixture).textContent).toContain('Escolha uma conta diferente da origem');
  });

  it('na edição, preenche e envia o updatedAt lido', async () => {
    const stored = api.storeTransfer('tr-1', {
      fromAccountId: SHARED_ACCOUNT.id,
      toAccountId: MY_ACCOUNT.id,
      amountCents: 5_000,
      transactionDate: '2026-11-10',
      referenceMonth: '2026-11-01',
      description: 'Reembolso',
    });
    await open('tr-1');
    expect(element(fixture).querySelector<HTMLInputElement>('#amount')?.value).toBe('50,00');

    setValue(fixture, '#amount', '60,00');
    await submit(fixture);
    expect(api.updatedTransfers[0]).toMatchObject({
      amountCents: 6_000,
      updatedAt: stored.updatedAt,
    });
  });

  it('aporte na caixinha: manda para a caixinha, sem formulário nem excluir', async () => {
    vi.spyOn(api, 'listAccounts').mockReturnValue(of([MY_ACCOUNT, MY_BOX]));
    api.storeTransfer('tr-box', {
      fromAccountId: MY_ACCOUNT.id,
      toAccountId: MY_BOX.id,
      amountCents: 40_000,
      transactionDate: '2026-11-10',
      referenceMonth: '2026-11-01',
      description: 'Aporte',
    });
    await open('tr-box');
    const root = element(fixture);
    expect(root.textContent?.replace(/\s+/g, ' ')).toContain(
      'Este é um aporte ou resgate: corrija ou exclua na caixinha',
    );
    expect(root.querySelector('a[href="/wealth/investments/acc-box"]')).not.toBeNull();
    expect(root.querySelector('form')).toBeNull();
    expect(root.textContent).not.toContain('Excluir transferência');
  });
});
