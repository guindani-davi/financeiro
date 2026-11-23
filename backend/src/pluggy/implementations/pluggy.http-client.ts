import { Injectable, Logger } from '@nestjs/common';
import { PluggyCredentialsInvalidException } from '../exceptions/pluggy-credentials-invalid/pluggy-credentials-invalid.exception.js';
import { PluggyItemNotFoundException } from '../exceptions/pluggy-item-not-found/pluggy-item-not-found.exception.js';
import { PluggyUnavailableException } from '../exceptions/pluggy-unavailable/pluggy-unavailable.exception.js';
import { IPluggyClient, type PluggyAccount, type PluggyItem } from '../i.pluggy.client.js';

const API = 'https://api.pluggy.ai';
const TIMEOUT_MS = 15_000;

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
