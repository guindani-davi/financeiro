import { Injectable, Logger } from '@nestjs/common';
import { PluggyCredentialsInvalidException } from '../exceptions/pluggy-credentials-invalid/pluggy-credentials-invalid.exception.js';
import { PluggyItemNotFoundException } from '../exceptions/pluggy-item-not-found/pluggy-item-not-found.exception.js';
import { PluggyUnavailableException } from '../exceptions/pluggy-unavailable/pluggy-unavailable.exception.js';
import {
  IPluggyClient,
  type PluggyAccount,
  type PluggyBill,
  type PluggyItem,
  type PluggyParty,
  type PluggyTransaction,
} from '../i.pluggy.client.js';

const API = 'https://api.pluggy.ai';
const TIMEOUT_MS = 15_000;
/** Teto de páginas por conta: protege contra um cursor que nunca termina. */
const MAX_PAGES = 100;

type RawObject = Record<string, unknown>;

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const number = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const object = (value: unknown): RawObject | null =>
  value !== null && typeof value === 'object' ? (value as RawObject) : null;

function party(value: unknown): PluggyParty | null {
  const raw = object(value);
  if (!raw) return null;
  const document = object(raw['documentNumber']);
  return {
    name: text(raw['name']),
    documentType: text(document?.['type']),
    document: text(document?.['value']),
  };
}

/** O `next` da v2 vem como query pronta, caminho ou URL; vira o caminho da próxima chamada. */
function nextPath(next: unknown): string | null {
  if (typeof next !== 'string' || next === '') return null;
  if (next.startsWith('http')) {
    const url = new URL(next);
    return url.pathname + url.search;
  }
  if (next.startsWith('/')) return next;
  return `/v2/transactions${next.startsWith('?') ? next : `?${next}`}`;
}

interface RawAccount {
  id: string;
  type: string;
  subtype?: string | null;
  name?: string | null;
  number?: string | null;
  balance?: number | null;
}

@Injectable()
export class PluggyHttpClient extends IPluggyClient {
  private readonly logger = new Logger('Pluggy');

  public async authenticate(clientId: string, clientSecret: string): Promise<string> {
    const response = await this.request('/auth', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clientId, clientSecret }),
    });
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new PluggyCredentialsInvalidException();
    }
    const body = (await this.json(response, 'POST /auth')) as { apiKey?: string };
    if (!body.apiKey) throw new PluggyUnavailableException();
    return body.apiKey;
  }

  public async getItem(apiKey: string, itemId: string): Promise<PluggyItem> {
    const response = await this.request(`/items/${encodeURIComponent(itemId)}`, {
      headers: { 'X-API-KEY': apiKey },
    });
    if (response.status === 404 || response.status === 400) {
      throw new PluggyItemNotFoundException();
    }
    const item = (await this.json(response, 'GET /items/{id}')) as Record<string, unknown>;
    return {
      id: String(item['id']),
      status: String(item['status'] ?? 'UNKNOWN'),
      executionStatus: typeof item['executionStatus'] === 'string' ? item['executionStatus'] : null,
      consentExpiresAt:
        typeof item['consentExpiresAt'] === 'string' ? item['consentExpiresAt'] : null,
      lastUpdatedAt: typeof item['lastUpdatedAt'] === 'string' ? item['lastUpdatedAt'] : null,
    };
  }

  public async listAccounts(apiKey: string, itemId: string): Promise<PluggyAccount[]> {
    const response = await this.request(`/accounts?itemId=${encodeURIComponent(itemId)}`, {
      headers: { 'X-API-KEY': apiKey },
    });
    const body = (await this.json(response, 'GET /accounts')) as { results?: RawAccount[] };
    return (body.results ?? []).map((account) => ({
      id: account.id,
      type: account.type,
      subtype: account.subtype ?? null,
      name: account.name ?? 'Conta',
      number: account.number ?? null,
      balance: account.balance ?? 0,
    }));
  }

  public async listTransactions(
    apiKey: string,
    accountId: string,
    dateFrom: string,
    dateTo: string,
  ): Promise<PluggyTransaction[]> {
    const transactions: PluggyTransaction[] = [];
    let path: string | null =
      `/v2/transactions?${new URLSearchParams({ accountId, dateFrom, dateTo }).toString()}`;
    for (let page = 0; path && page < MAX_PAGES; page++) {
      const response = await this.request(path, { headers: { 'X-API-KEY': apiKey } });
      const body = object(await this.json(response, 'GET /v2/transactions'));
      const results = Array.isArray(body?.['results']) ? (body['results'] as unknown[]) : [];
      for (const value of results) {
        const raw = object(value);
        if (!raw || typeof raw['id'] !== 'string' || typeof raw['amount'] !== 'number') continue;
        const paymentData = object(raw['paymentData']);
        const card = object(raw['creditCardMetadata']);
        transactions.push({
          id: raw['id'],
          date: text(raw['date']) ?? '',
          description: text(raw['description']) ?? text(raw['descriptionRaw']) ?? '',
          amount: raw['amount'],
          status: text(raw['status']) ?? 'POSTED',
          category: text(raw['category']),
          categoryId: text(raw['categoryId']),
          operationType: text(raw['operationType']),
          payer: party(paymentData?.['payer']),
          receiver: party(paymentData?.['receiver']),
          billForecastDate: text(card?.['billForecastDate']),
          billId: text(card?.['billId']),
          installmentNumber: number(card?.['installmentNumber']),
          totalInstallments: number(card?.['totalInstallments']),
          purchaseDate: text(card?.['purchaseDate']),
        });
      }
      path = nextPath(body?.['next']);
    }
    return transactions;
  }

  public async listBills(apiKey: string, accountId: string): Promise<PluggyBill[]> {
    const response = await this.request(`/bills?accountId=${encodeURIComponent(accountId)}`, {
      headers: { 'X-API-KEY': apiKey },
    });
    const body = object(await this.json(response, 'GET /bills'));
    const results = Array.isArray(body?.['results']) ? (body['results'] as unknown[]) : [];
    return results.flatMap((value): PluggyBill[] => {
      const raw = object(value);
      const id = text(raw?.['id']);
      const dueDate = text(raw?.['dueDate']);
      const totalAmount = number(raw?.['totalAmount']);
      if (!raw || !id || !dueDate || totalAmount === null) return [];
      const payments = Array.isArray(raw['payments']) ? (raw['payments'] as unknown[]) : [];
      return [
        {
          id,
          dueDate,
          closingDate: text(raw['billClosingDate']),
          totalAmount,
          minimumPaymentAmount: number(raw['minimumPaymentAmount']),
          paidAmount: payments.reduce<number>(
            (sum, payment) => sum + (number(object(payment)?.['amount']) ?? 0),
            0,
          ),
        },
      ];
    });
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(`${API}${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (error) {
      this.logger.warn(`Falha de rede com o Pluggy: ${String(error)}`);
      throw new PluggyUnavailableException();
    }
  }

  /** Erro inesperado vira "Pluggy indisponível"; o corpo do erro não é logado (pode ter dados). */
  private async json(response: Response, label: string): Promise<unknown> {
    if (!response.ok) {
      this.logger.warn(`${label} respondeu HTTP ${response.status}`);
      throw new PluggyUnavailableException();
    }
    return response.json();
  }
}
