// Relatório ANONIMIZADO dos dados do Pluggy, para decidir o mapeamento da fase 2 sem expor
// dados pessoais. Regra: só saem nomes de campos, tipos, contagens e os valores de uma lista
// fechada de campos "de catálogo" (tipo, status, categoria...). Valores, descrições, nomes,
// documentos e números de conta nunca entram.

/** Campos cujos VALORES podem aparecer (são catálogos do provedor, não dados da pessoa). */
export const CATALOG_FIELDS = {
  item: ['connector.name', 'connector.type', 'status', 'executionStatus', 'statusDetail'],
  account: [
    'type',
    'subtype',
    'currencyCode',
    'creditData.level',
    'creditData.brand',
    'creditData.status',
  ],
  transaction: [
    'type',
    'status',
    'category',
    'categoryId',
    'currencyCode',
    'operationType',
    'paymentData.paymentMethod',
    'creditCardMetadata.installmentNumber',
    'creditCardMetadata.totalInstallments',
  ],
  bill: ['currencyCode'],
  investment: ['type', 'subtype', 'status', 'currencyCode'],
};

const MAX_DEPTH = 4;
const MAX_CATALOG_VALUE_LENGTH = 60;

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(T|$)/.test(value)) return 'date';
  return typeof value;
}

/** Caminho → { tipos, quantos registros têm o campo preenchido }. */
export function describeFields(records) {
  const fields = new Map();
  const visit = (value, path, depth, seen) => {
    if (path) {
      const entry = fields.get(path) ?? { types: new Set(), filled: 0 };
      entry.types.add(typeOf(value));
      if (value !== null && value !== undefined && value !== '' && !seen.has(path)) {
        entry.filled += 1;
        seen.add(path);
      }
      fields.set(path, entry);
    }
    if (depth >= MAX_DEPTH || value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const element of value.slice(0, 5)) visit(element, `${path}[]`, depth + 1, seen);
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      visit(child, path ? `${path}.${key}` : key, depth + 1, seen);
    }
  };
  for (const record of records) visit(record, '', 0, new Set());
  return fields;
}

function valueAt(record, path) {
  return path
    .split('.')
    .reduce((current, key) => (current == null ? undefined : current[key]), record);
}

/** Contagem dos valores dos campos de catálogo. */
export function catalogValues(records, paths) {
  const result = new Map();
  for (const path of paths) {
    const counts = new Map();
    for (const record of records) {
      const value = valueAt(record, path);
      if (!['string', 'number', 'boolean'].includes(typeof value)) continue;
      const key = String(value);
      if (key.length > MAX_CATALOG_VALUE_LENGTH) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    if (counts.size > 0) result.set(path, counts);
  }
  return result;
}

function median(numbers) {
  if (numbers.length === 0) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function dateOnly(value) {
  return typeof value === 'string' ? value.slice(0, 10) : null;
}

/** Fatos sobre as transações que importam para o mapeamento (sem valores). */
export function transactionFacts(transactions, accountTypeById) {
  const signs = new Map();
  const descriptionLengths = [];
  let sameAsRaw = 0;
  let withRaw = 0;
  const dates = [];
  for (const transaction of transactions) {
    const accountType = accountTypeById.get(transaction.accountId) ?? '?';
    const sign = transaction.amount > 0 ? '+' : transaction.amount < 0 ? '−' : '0';
    const key = `${accountType} / ${transaction.type ?? '?'} / ${sign}`;
    signs.set(key, (signs.get(key) ?? 0) + 1);
    if (typeof transaction.description === 'string') {
      descriptionLengths.push(transaction.description.length);
    }
    if (typeof transaction.descriptionRaw === 'string') {
      withRaw += 1;
      if (transaction.descriptionRaw === transaction.description) sameAsRaw += 1;
    }
    const date = dateOnly(transaction.date);
    if (date) dates.push(date);
  }
  dates.sort();
  return {
    total: transactions.length,
    firstDate: dates[0] ?? null,
    lastDate: dates.at(-1) ?? null,
    signs,
    description: {
      min: descriptionLengths.length ? Math.min(...descriptionLengths) : 0,
      median: median(descriptionLengths),
      max: descriptionLengths.length ? Math.max(...descriptionLengths) : 0,
    },
    descriptionRaw: { present: withRaw, sameAsDescription: sameAsRaw },
  };
}

function fieldTable(fields, total) {
  const lines = ['| Campo | Tipos | Preenchido |', '|---|---|---|'];
  for (const [path, entry] of [...fields.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(
      `| \`${path}\` | ${[...entry.types].sort().join(', ')} | ${entry.filled}/${total} |`,
    );
  }
  return lines.join('\n');
}

function catalogTable(values) {
  if (values.size === 0) return '_(nenhum valor de catálogo)_';
  const lines = ['| Campo | Valores (quantidade) |', '|---|---|'];
  for (const [path, counts] of values) {
    const list = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([value, count]) => `${value} (${count})`)
      .join(', ');
    lines.push(`| \`${path}\` | ${list} |`);
  }
  return lines.join('\n');
}

function section(title, records, kind) {
  if (records.length === 0) return `### ${title}\n\n_(nenhum registro)_\n`;
  return [
    `### ${title} (${records.length})`,
    '',
    catalogTable(catalogValues(records, CATALOG_FIELDS[kind])),
    '',
    '<details><summary>Campos</summary>',
    '',
    fieldTable(describeFields(records), records.length),
    '',
    '</details>',
    '',
  ].join('\n');
}

/**
 * Monta o relatório em Markdown.
 * @param {{ generatedAt: string, windowDays: number, items: Array<{
 *   label: string, item: object | null, accounts: object[], transactions: object[],
 *   bills: object[], investments: object[], calls: Array<{ endpoint: string, status: string }>
 * }> }} data
 */
export function buildReport(data) {
  const parts = [
    '# Inspeção Pluggy (anonimizada)',
    '',
    `Gerado em ${data.generatedAt.slice(0, 10)} · transações dos últimos ${data.windowDays} dias.`,
    '',
    '> Só nomes de campos, tipos, contagens e valores de catálogo (tipo, status, categoria).',
    '> Nenhum valor em dinheiro, descrição, nome, documento ou número de conta.',
    '',
  ];

  data.items.forEach((entry, index) => {
    const connector = entry.item?.connector?.name ?? 'desconhecido';
    parts.push(`## Conexão ${index + 1}: ${connector}`, '');

    if (entry.item) {
      parts.push(
        `- Status: ${entry.item.status ?? '?'} · execução: ${entry.item.executionStatus ?? '?'}`,
        `- Última atualização: ${dateOnly(entry.item.lastUpdatedAt) ?? '?'}`,
        `- Consentimento expira em: ${dateOnly(entry.item.consentExpiresAt) ?? 'não informado'}`,
        `- Produtos: ${(entry.item.products ?? []).join(', ') || 'não informado'}`,
        '',
      );
    }

    parts.push('### Chamadas', '', '| Endpoint | Resultado |', '|---|---|');
    for (const call of entry.calls) parts.push(`| ${call.endpoint} | ${call.status} |`);
    parts.push('');

    parts.push(section('Contas', entry.accounts, 'account'));

    const accountTypeById = new Map(
      entry.accounts.map((account) => [account.id, `${account.type}/${account.subtype ?? '-'}`]),
    );
    const facts = transactionFacts(entry.transactions, accountTypeById);
    parts.push(section('Transações', entry.transactions, 'transaction'));
    if (facts.total > 0) {
      parts.push(
        '#### Fatos das transações',
        '',
        `- Período: ${facts.firstDate} a ${facts.lastDate}`,
        `- Tamanho da descrição: mín. ${facts.description.min}, mediana ${facts.description.median}, máx. ${facts.description.max}`,
        `- \`descriptionRaw\` presente em ${facts.descriptionRaw.present}; igual à \`description\` em ${facts.descriptionRaw.sameAsDescription}`,
        '',
        '| Conta / tipo / sinal do valor | Quantidade |',
        '|---|---|',
        ...[...facts.signs.entries()].sort().map(([key, count]) => `| ${key} | ${count} |`),
        '',
      );
    }

    parts.push(section('Faturas de cartão', entry.bills, 'bill'));
    parts.push(section('Investimentos', entry.investments, 'investment'));
  });

  return parts.join('\n');
}
