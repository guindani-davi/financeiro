// Inspeção dos dados reais do Meu Pluggy (fase 2, primeira tarefa).
// Uso: npm run pluggy:inspect
// Pede o Client ID, o Client Secret (sem eco) e os itemIds; lê a API do Pluggy só em memória
// e grava APENAS o relatório anonimizado (scripts/pluggy/anonymize.mjs) em inspection/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { buildReport } from './anonymize.mjs';

const API = 'https://api.pluggy.ai';
const WINDOW_DAYS = 90;
/** A v2 tem tamanho de página fixo: folga para 90 dias de um cartão movimentado. */
const MAX_PAGES = 40;

class MutableOutput extends Writable {
  muted = false;
  _write(chunk, _encoding, callback) {
    if (!this.muted) process.stdout.write(chunk);
    callback();
  }
}

const interactive = Boolean(process.stdin.isTTY);
const output = new MutableOutput();
const reader = createInterface({ input: process.stdin, output, terminal: interactive });
const lines = reader[Symbol.asyncIterator]();

async function ask(question, hidden = false) {
  process.stdout.write(question);
  output.muted = hidden && interactive;
  const { value, done } = await lines.next();
  output.muted = false;
  if (hidden || !interactive) process.stdout.write('\n');
  if (done) throw new Error('Entrada encerrada antes de todas as respostas.');
  return String(value).trim();
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

async function authenticate(clientId, clientSecret) {
  const response = await fetch(`${API}/auth`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ clientId, clientSecret }),
  });
  if (!response.ok) {
    throw new Error(
      `Falha na autenticação (HTTP ${response.status}). Confira o Client ID e o Secret.`,
    );
  }
  return (await response.json()).apiKey;
}

/** GET com o status registrado para o relatório (sem corpo de erro, que pode ter dados). */
async function get(apiKey, path, calls, label) {
  const response = await fetch(`${API}${path}`, { headers: { 'X-API-KEY': apiKey } });
  calls.push({ endpoint: label, status: response.ok ? 'ok' : `HTTP ${response.status}` });
  return response.ok ? response.json() : null;
}

/** Converte o `next` da v2 (query pronta ou caminho) no caminho da próxima chamada. */
function nextPath(next) {
  if (typeof next !== 'string' || next === '') return null;
  if (next.startsWith('http')) return new URL(next).pathname + new URL(next).search;
  if (next.startsWith('/')) return next;
  return `/v2/transactions${next.startsWith('?') ? next : `?${next}`}`;
}

async function inspectItem(apiKey, itemId, from, to) {
  const calls = [];
  const item = await get(apiKey, `/items/${encodeURIComponent(itemId)}`, calls, 'GET /items/{id}');
  const accounts =
    (await get(apiKey, `/accounts?itemId=${encodeURIComponent(itemId)}`, calls, 'GET /accounts'))
      ?.results ?? [];

  const transactions = [];
  const bills = [];
  for (const account of accounts) {
    // O GET /transactions antigo responde 410 para aplicações novas: v2, com cursor. O `next`
    // da resposta já é a query da próxima página (até vir nulo).
    const query = new URLSearchParams({ accountId: account.id, dateFrom: from, dateTo: to });
    let path = `/v2/transactions?${query}`;
    for (let page = 1; page <= MAX_PAGES && path; page++) {
      const result = await get(
        apiKey,
        path,
        calls,
        `GET /v2/transactions (${account.type}, pág. ${page})`,
      );
      transactions.push(...(result?.results ?? []));
      path = nextPath(result?.next);
    }
    if (account.type === 'CREDIT') {
      const result = await get(
        apiKey,
        `/bills?accountId=${encodeURIComponent(account.id)}`,
        calls,
        'GET /bills (cartão)',
      );
      bills.push(...(result?.results ?? []));
    }
  }

  const investments =
    (
      await get(
        apiKey,
        `/investments?itemId=${encodeURIComponent(itemId)}`,
        calls,
        'GET /investments',
      )
    )?.results ?? [];

  return { label: itemId, item, accounts, transactions, bills, investments, calls };
}

async function main() {
  console.log('Inspeção do Meu Pluggy. Nada além do relatório anonimizado é gravado.\n');
  const clientId = await ask('Client ID: ');
  const clientSecret = await ask('Client Secret: ', true);
  const itemIds = (await ask('itemIds (separados por vírgula): '))
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  reader.close();
  if (!clientId || !clientSecret || itemIds.length === 0) {
    throw new Error('Informe o Client ID, o Client Secret e pelo menos um itemId.');
  }

  const apiKey = await authenticate(clientId, clientSecret);
  const to = new Date();
  const from = new Date(to.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const items = [];
  for (const itemId of itemIds) {
    process.stdout.write(`Lendo a conexão ${items.length + 1} de ${itemIds.length}… `);
    items.push(await inspectItem(apiKey, itemId, isoDate(from), isoDate(to)));
    console.log('ok');
  }

  const report = buildReport({ generatedAt: to.toISOString(), windowDays: WINDOW_DAYS, items });
  const folder = resolve(process.cwd(), 'inspection');
  mkdirSync(folder, { recursive: true });
  const file = resolve(folder, `pluggy-${to.toISOString().replace(/[:.]/g, '-')}.md`);
  writeFileSync(file, report, 'utf8');
  console.log(`\nRelatório anonimizado: ${file}`);
  console.log('Confira o conteúdo antes de compartilhar.');
}

main().catch((error) => {
  console.error(`\nErro: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
