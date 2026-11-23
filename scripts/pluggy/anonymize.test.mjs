// O relatório de inspeção não pode vazar dados pessoais. Roda com: node --test scripts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReport, describeFields } from './anonymize.mjs';

/** Marcadores que só existem em campos pessoais: nenhum pode aparecer no relatório. */
const SECRETS = [
  'MARCADOR-NOME-TITULAR',
  'MARCADOR-DESCRICAO',
  'MARCADOR-CONTRAPARTE',
  '123.456.789-00',
  '0001-99887766',
  '98765.43',
  'MARCADOR-CAIXINHA-VIAGEM',
  'MARCADOR-ITEM-ID',
  'MARCADOR-ACCOUNT-ID',
];

const data = {
  generatedAt: '2026-11-23T12:00:00.000Z',
  windowDays: 90,
  items: [
    {
      label: 'MARCADOR-ITEM-ID',
      item: {
        id: 'MARCADOR-ITEM-ID',
        status: 'UPDATED',
        executionStatus: 'SUCCESS',
        connector: { name: 'Nubank', type: 'PERSONAL_BANK' },
        lastUpdatedAt: '2026-11-22T10:00:00.000Z',
        consentExpiresAt: '2027-11-01T00:00:00.000Z',
        products: ['ACCOUNTS', 'TRANSACTIONS'],
        statusDetail: { accounts: { isUpdated: true } },
      },
      accounts: [
        {
          id: 'MARCADOR-ACCOUNT-ID',
          type: 'BANK',
          subtype: 'CHECKING_ACCOUNT',
          name: 'MARCADOR-NOME-TITULAR',
          number: '0001-99887766',
          owner: 'MARCADOR-NOME-TITULAR',
          taxNumber: '123.456.789-00',
          balance: 98765.43,
          currencyCode: 'BRL',
        },
      ],
      transactions: [
        {
          id: 'tx-1',
          accountId: 'MARCADOR-ACCOUNT-ID',
          date: '2026-11-10T00:00:00.000Z',
          description: 'MARCADOR-DESCRICAO',
          descriptionRaw: 'MARCADOR-DESCRICAO',
          amount: -98765.43,
          type: 'DEBIT',
          status: 'POSTED',
          category: 'Groceries',
          paymentData: {
            paymentMethod: 'PIX',
            receiver: { name: 'MARCADOR-CONTRAPARTE', documentNumber: { value: '123.456.789-00' } },
          },
          creditCardMetadata: { installmentNumber: 3, totalInstallments: 10 },
        },
      ],
      bills: [{ id: 'bill-1', dueDate: '2026-12-10', totalAmount: 98765.43 }],
      investments: [
        {
          id: 'inv-1',
          name: 'MARCADOR-CAIXINHA-VIAGEM',
          type: 'FIXED_INCOME',
          subtype: 'CDB',
          balance: 98765.43,
        },
      ],
      calls: [{ endpoint: 'GET /accounts', status: 'ok' }],
    },
  ],
};

test('o relatório não contém nenhum valor de campo pessoal', () => {
  const report = buildReport(data);
  for (const secret of SECRETS) {
    assert.equal(report.includes(secret), false, `o relatório vazou "${secret}"`);
  }
});

test('o relatório traz o que interessa: catálogos, campos e fatos', () => {
  const report = buildReport(data);
  for (const expected of [
    'Nubank',
    'CHECKING_ACCOUNT',
    'Groceries',
    'PIX',
    '`paymentData.receiver.name`',
    'BANK/CHECKING_ACCOUNT / DEBIT / −',
    'FIXED_INCOME',
    '2027-11-01',
    'Faturas de cartão (1)',
  ]) {
    assert.ok(report.includes(expected), `faltou "${expected}" no relatório`);
  }
});

test('describeFields conta quantos registros têm cada campo', () => {
  const fields = describeFields([{ a: 1, b: { c: 'x' } }, { a: null }]);
  assert.equal(fields.get('a').filled, 1);
  assert.deepEqual([...fields.get('a').types].sort(), ['null', 'number']);
  assert.equal(fields.get('b.c').filled, 1);
});
