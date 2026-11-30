import { type Transaction, TransactionType } from '@financeiro/shared';

export const TYPE_LABELS: Readonly<Record<TransactionType, string>> = {
  [TransactionType.EXPENSE]: 'Despesa',
  [TransactionType.INCOME]: 'Receita',
  [TransactionType.TRANSFER]: 'Transferência',
  [TransactionType.ADJUSTMENT]: 'Ajuste',
  [TransactionType.CARD_BILL_PAYMENT]: 'Pagamento de fatura',
  [TransactionType.INVESTMENT_DEPOSIT]: 'Aplicação',
  [TransactionType.INVESTMENT_WITHDRAWAL]: 'Resgate',
  [TransactionType.REFUND]: 'Reembolso',
};

/** Marca de ordem de bytes: faz o Excel abrir o arquivo como UTF-8 (acentos certos). */
export const BOM = String.fromCharCode(0xfeff);

export const CSV_HEADER = [
  'Data',
  'Competência',
  'Conta',
  'Tipo',
  'Descrição',
  'Categoria',
  'Subcategoria',
  'Valor do item',
  'Valor do lançamento',
  'Parcela',
  'Dividido com',
];

export interface CsvLookups {
  readonly accountName: (id: string) => string;
  readonly subcategory: (id: string) => { readonly category: string; readonly name: string } | null;
  readonly personName: (id: string) => string;
}

/** Centavos → "1234,56" (sem milhar, para o Excel ler como número). */
export function csvMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  return `${sign}${Math.floor(absolute / 100)},${String(absolute % 100).padStart(2, '0')}`;
}

/** `AAAA-MM-DD` → `dd/mm/aaaa`. */
function csvDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

/**
 * Texto livre numa célula: entre aspas se precisar, e com `'` na frente se começar como fórmula
 * (`=`, `+`, `-`, `@`), para o Excel não executar.
 */
export function csvText(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * CSV dos lançamentos (UC-62): uma linha por item (o lançamento sem itens vira uma linha), no
 * formato do Excel em português: `;`, vírgula decimal, datas dd/mm/aaaa, UTF-8 com BOM.
 * Recebe os lançamentos já com a privacidade aplicada (G37).
 */
export function transactionsCsv(transactions: readonly Transaction[], lookups: CsvLookups): string {
  const lines = [CSV_HEADER.join(';')];
  for (const transaction of transactions) {
    const sign = transaction.amountCents < 0 ? -1 : 1;
    const common = [
      csvDate(transaction.transactionDate),
      csvDate(transaction.referenceMonth).slice(3),
      csvText(lookups.accountName(transaction.accountId)),
      TYPE_LABELS[transaction.type],
      csvText(transaction.description),
    ];
    const installment =
      transaction.installmentNumber !== null && transaction.installmentCount !== null
        ? `${transaction.installmentNumber}/${transaction.installmentCount}`
        : '';
    const total = csvMoney(transaction.amountCents);
    if (transaction.items.length === 0) {
      lines.push([...common, '', '', '', total, installment, ''].join(';'));
      continue;
    }
    for (const item of transaction.items) {
      const sub = lookups.subcategory(item.subcategoryId);
      const shares = item.shares
        .map(
          (share) =>
            `${lookups.personName(share.personId)}: ${csvMoney(share.expectedAmountCents)}`,
        )
        .join(' | ');
      lines.push(
        [
          ...common,
          csvText(sub?.category ?? ''),
          csvText(sub?.name ?? ''),
          csvMoney(sign * item.amountCents),
          total,
          installment,
          csvText(shares),
        ].join(';'),
      );
    }
  }
  return `${BOM}${lines.join('\r\n')}\r\n`;
}
