import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ATTACHMENT_MAX_BYTES } from '@financeiro/shared';
import { prepareUpload, UploadTooLargeError } from '../../../../core/files/prepare-upload';
import { FakeTransactionsApi } from '../../../../testing/fake-transactions.api';
import { ITransactionsApi } from '../../data/i.transactions.api';
import { TransactionsStore } from '../../state/transactions.store';
import { TransactionAttachments } from './transaction-attachments';

describe('TransactionAttachments', () => {
  let api: FakeTransactionsApi;
  let fixture: ComponentFixture<TransactionAttachments>;

  async function render(canWrite: boolean): Promise<HTMLElement> {
    fixture = TestBed.createComponent(TransactionAttachments);
    fixture.componentRef.setInput('transactionId', 'tx-1');
    fixture.componentRef.setInput('canWrite', canWrite);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    api = new FakeTransactionsApi();
    TestBed.configureTestingModule({
      imports: [TransactionAttachments],
      providers: [TransactionsStore, { provide: ITransactionsApi, useValue: api }],
    });
  });

  it('envia o arquivo escolhido e mostra na lista', async () => {
    const element = await render(true);
    expect(element.textContent).toContain('Nenhum comprovante.');

    const input = element.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(['%PDF-1.4'], 'nota.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    expect(api.attachments.map((item) => item.fileName)).toEqual(['nota.pdf']);
    expect(element.textContent).toContain('nota.pdf');
  });

  it('só leitura: sem botão de anexar nem de excluir', async () => {
    api.uploadAttachment('tx-1', new File(['x'], 'recibo.pdf')).subscribe();
    const element = await render(false);
    expect(element.textContent).toContain('recibo.pdf');
    expect(element.querySelector('input[type="file"]')).toBeNull();
    expect(element.textContent).not.toContain('Excluir');
  });
});

describe('prepareUpload', () => {
  it('PDF e HEIC vão como estão', async () => {
    const pdf = new File(['%PDF-1.4'], 'nota.pdf', { type: 'application/pdf' });
    await expect(prepareUpload(pdf)).resolves.toBe(pdf);
  });

  it('recusa PDF acima de 4 MB antes de enviar', async () => {
    const big = new File([new Uint8Array(ATTACHMENT_MAX_BYTES + 1)], 'grande.pdf', {
      type: 'application/pdf',
    });
    await expect(prepareUpload(big)).rejects.toBeInstanceOf(UploadTooLargeError);
  });
});
