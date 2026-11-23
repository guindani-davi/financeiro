import { AccountType, BankStatus, ConnectionStatus, TransactionType } from '@financeiro/shared';
import type { PluggyAccount, PluggyItem, PluggyTransaction } from '../../pluggy/i.pluggy.client.js';
import { pluggyTransaction } from '../../testing/fake-pluggy.client.js';
import {
  addDays,
  balanceInAppSign,
  connectionStatusOf,
  dateInSaoPaulo,
  numberSuffix,
  suggestedAccountType,
  toCardBillRow,
  toImportedTransaction,
} from './pluggy.mapper.js';

const account = (overrides: Partial<PluggyAccount>): PluggyAccount => ({
  id: 'acc',
  type: 'BANK',
  subtype: 'CHECKING_ACCOUNT',
  name: 'Conta',
  number: null,
  balance: 0,
  ...overrides,
});

const item = (overrides: Partial<PluggyItem>): PluggyItem => ({
  id: 'item',
  status: 'UPDATED',
  executionStatus: 'SUCCESS',
  consentExpiresAt: null,
  lastUpdatedAt: null,
  ...overrides,
});

const NOW = new Date('2026-11-23T12:00:00.000Z');

describe('pluggy.mapper', () => {
  it('sugere o tipo de conta pelo tipo do Pluggy', () => {
    expect(suggestedAccountType(account({ type: 'BANK' }))).toBe(AccountType.CHECKING);
    expect(suggestedAccountType(account({ type: 'CREDIT' }))).toBe(AccountType.CREDIT_CARD);
    expect(suggestedAccountType(account({ type: 'INVESTMENT' }))).toBeNull();
  });

  it('converte o saldo para centavos e inverte o sinal do cartão (G14)', () => {
    expect(balanceInAppSign(account({ type: 'BANK', balance: 1234.56 }))).toBe(123_456);
    expect(balanceInAppSign(account({ type: 'BANK', balance: -10.1 }))).toBe(-1_010);
    expect(balanceInAppSign(account({ type: 'CREDIT', balance: 789.1 }))).toBe(-78_910);
    // Ruído de ponto flutuante do JSON não vira centavo a mais.
    expect(balanceInAppSign(account({ balance: 0.1 + 0.2 }))).toBe(30);
  });

  it('mostra só os 4 últimos dígitos do número', () => {
    expect(numberSuffix(account({ number: '0001/12345-6' }))).toBe('3456');
    expect(numberSuffix(account({ number: null }))).toBe('');
  });

  it('deriva o status da conexão', () => {
    expect(connectionStatusOf(item({}), NOW)).toBe(ConnectionStatus.ACTIVE);
    expect(connectionStatusOf(item({ status: 'UPDATING' }), NOW)).toBe(ConnectionStatus.ACTIVE);
    expect(connectionStatusOf(item({ status: 'LOGIN_ERROR' }), NOW)).toBe(ConnectionStatus.ERROR);
    expect(connectionStatusOf(item({ status: 'OUTDATED' }), NOW)).toBe(ConnectionStatus.ERROR);
    expect(connectionStatusOf(item({ consentExpiresAt: '2026-11-01T00:00:00.000Z' }), NOW)).toBe(
      ConnectionStatus.EXPIRED,
    );
    expect(connectionStatusOf(item({ consentExpiresAt: '2027-11-01T00:00:00.000Z' }), NOW)).toBe(
      ConnectionStatus.ACTIVE,
    );
  });
});

describe('toImportedTransaction', () => {
  const tx = (overrides: Partial<PluggyTransaction>) => pluggyTransaction(overrides);

  it('conta corrente: mantém o sinal e usa o dia de São Paulo', () => {
    const row = toImportedTransaction(
      tx({ id: 'ext-1', date: '2026-11-21T02:30:00.000Z', amount: -42.5 }),
      { type: 'BANK' },
      'id-1',
    );
    expect(row).toMatchObject({
      id: 'id-1',
      external_id: 'ext-1',
      transaction_date: '2026-11-20',
      reference_month: '2026-11-01',
      amount_cents: -4250,
      type: TransactionType.EXPENSE,
      bank_status: BankStatus.POSTED,
    });
  });

  it('cartão: inverte o sinal (G14) e usa a competência da fatura', () => {
    const row = toImportedTransaction(
      tx({ amount: 100, status: 'PENDING', billForecastDate: '2026-12-10' }),
      { type: 'CREDIT' },
      'id',
    );
    expect(row).toMatchObject({
      amount_cents: -10_000,
      reference_month: '2026-12-01',
      bank_status: BankStatus.PENDING,
      type: TransactionType.EXPENSE,
    });
  });

  it('sugere o tipo pelo operationType', () => {
    const typeOf = (overrides: Partial<PluggyTransaction>, accountType = 'BANK') =>
      toImportedTransaction(tx(overrides), { type: accountType }, 'id')?.type;
    expect(typeOf({ operationType: 'PAGAMENTO_FATURA', amount: -500 })).toBe(
      TransactionType.CARD_BILL_PAYMENT,
    );
    expect(
      typeOf({ operationType: 'OUTROS', categoryId: '05100000', amount: -500 }, 'CREDIT'),
    ).toBe(TransactionType.CARD_BILL_PAYMENT);
    expect(typeOf({ operationType: 'ESTORNO', amount: 30 })).toBe(TransactionType.REFUND);
    expect(typeOf({ operationType: 'RESGATE_APLIC_FINANCEIRA', amount: 200 })).toBe(
      TransactionType.INVESTMENT_WITHDRAWAL,
    );
    expect(typeOf({ operationType: 'OUTROS', categoryId: '03000000', amount: -200 })).toBe(
      TransactionType.INVESTMENT_DEPOSIT,
    );
    expect(typeOf({ operationType: 'RENDIMENTO_APLIC_FINANCEIRA', amount: 2 })).toBe(
      TransactionType.INCOME,
    );
    expect(typeOf({ operationType: 'PIX', amount: 50 })).toBe(TransactionType.INCOME);
  });

  it('guarda a outra ponta do Pix', () => {
    const payer = { name: 'Fulano', documentType: 'CPF', document: '***.123.456-**' };
    const receiver = { name: 'Loja', documentType: 'CNPJ', document: '12.345.678/0001-90' };
    expect(
      toImportedTransaction(tx({ amount: 10, payer, receiver }), { type: 'BANK' }, 'id')
        ?.counterparty,
    ).toEqual(payer);
    expect(
      toImportedTransaction(tx({ amount: -10, payer, receiver }), { type: 'BANK' }, 'id')
        ?.counterparty,
    ).toEqual(receiver);
    expect(toImportedTransaction(tx({}), { type: 'BANK' }, 'id')?.counterparty).toBeNull();
  });

  it('ignora valor zero e data inválida; limpa a descrição', () => {
    expect(toImportedTransaction(tx({ amount: 0 }), { type: 'BANK' }, 'id')).toBeNull();
    expect(toImportedTransaction(tx({ date: 'x' }), { type: 'BANK' }, 'id')).toBeNull();
    expect(
      toImportedTransaction(tx({ description: '  PIX   ENVIADO  ' }), { type: 'BANK' }, 'id')
        ?.description,
    ).toBe('PIX ENVIADO');
    expect(
      toImportedTransaction(tx({ description: '   ' }), { type: 'BANK' }, 'id')?.description,
    ).toBe('Sem descrição');
  });
});

describe('datas', () => {
  it('soma dias e converte para São Paulo', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(dateInSaoPaulo(new Date('2026-11-23T02:59:00.000Z'))).toBe('2026-11-22');
  });
});

describe('faturas e parcelas do cartão', () => {
  it('converte a fatura: competência do vencimento, valores em centavos', () => {
    expect(
      toCardBillRow(
        {
          id: 'bill-1',
          dueDate: '2026-12-10T03:00:00.000Z',
          closingDate: '2026-12-03T03:00:00.000Z',
          totalAmount: 1234.5,
          minimumPaymentAmount: 185.18,
          paidAmount: 1234.5,
        },
        'id',
      ),
    ).toEqual({
      id: 'id',
      external_id: 'bill-1',
      reference_month: '2026-12-01',
      closing_date: '2026-12-03',
      due_date: '2026-12-10',
      total_cents: 123_450,
      minimum_payment_cents: 18_518,
      paid_cents: 123_450,
    });
  });

  it('guarda fatura e parcela só no cartão', () => {
    const tx = pluggyTransaction({
      amount: 100,
      billId: 'bill-1',
      installmentNumber: 3,
      totalInstallments: 10,
      purchaseDate: '2026-08-10T15:00:00.000Z',
    });
    expect(toImportedTransaction(tx, { type: 'CREDIT' }, 'id')).toMatchObject({
      bill_external_id: 'bill-1',
      installment_number: 3,
      installment_count: 10,
      purchase_date: '2026-08-10',
    });
    expect(toImportedTransaction(tx, { type: 'BANK' }, 'id')).toMatchObject({
      bill_external_id: null,
      installment_number: null,
    });
    // "1 de 1" não é parcelamento.
    expect(
      toImportedTransaction(
        pluggyTransaction({ amount: 50, installmentNumber: 1, totalInstallments: 1 }),
        { type: 'CREDIT' },
        'id',
      )?.installment_count,
    ).toBeNull();
  });
});
