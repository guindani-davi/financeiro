import { Transaction, TransactionItem, TransactionType } from '@financeiro/shared';
import { BOM, csvMoney, csvText, transactionsCsv } from './transactions-csv.js';

const lookups = {
  accountName: (id: string) => (id === 'acc' ? 'Conta Nubank' : 'Cartão; casal'),
  subcategory: (id: string) =>
    id === 'market'
      ? { category: 'Alimentação', name: 'Mercado' }
      : { category: 'Lazer', name: 'Bar' },
  personName: () => 'Pai',
};

const expense = new Transaction(
  't1',
  'acc',
  TransactionType.EXPENSE,
  '2026-11-05',
  '2026-11-01',
  -15_050,
  'Compra "grande"',
  'x',
  null,
  [
    new TransactionItem('i1', 'market', 10_050, null, false, [
      { personId: 'p', expectedAmountCents: 2_000 },
    ]),
    new TransactionItem('i2', 'bar', 5_000, null, false),
  ],
  'u',
  2,
  10,
);
const transfer = new Transaction(
  't2',
  'card',
  TransactionType.TRANSFER,
  '2026-11-10',
  '2026-11-01',
  80_000,
  '=SOMA(A1)',
  'x',
  'tr',
  [],
  'u',
);

describe('transactionsCsv', () => {
  it('uma linha por item; sem itens, uma linha; formato do Excel em português', () => {
    const csv = transactionsCsv([expense, transfer], lookups);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.split('\r\n')).toEqual([
      `${BOM}Data;Competência;Conta;Tipo;Descrição;Categoria;Subcategoria;Valor do item;Valor do lançamento;Parcela;Dividido com`,
      '05/11/2026;11/2026;Conta Nubank;Despesa;"Compra ""grande""";Alimentação;Mercado;-100,50;-150,50;2/10;Pai: 20,00',
      '05/11/2026;11/2026;Conta Nubank;Despesa;"Compra ""grande""";Lazer;Bar;-50,00;-150,50;2/10;',
      '10/11/2026;11/2026;"Cartão; casal";Transferência;\'=SOMA(A1);;;;800,00;;',
      '',
    ]);
  });

  it('valores e textos', () => {
    expect(csvMoney(-5)).toBe('-0,05');
    expect(csvMoney(123_456_789)).toBe('1234567,89');
    expect(csvText('@x')).toBe("'@x");
    expect(csvText('linha\nnova')).toBe('"linha\nnova"');
  });
});
