/** Pluggy falso, para testes (não entra no build). */
import { PluggyCredentialsInvalidException } from '../pluggy/exceptions/pluggy-credentials-invalid/pluggy-credentials-invalid.exception.js';
import { PluggyItemNotFoundException } from '../pluggy/exceptions/pluggy-item-not-found/pluggy-item-not-found.exception.js';
import { IPluggyClient, type PluggyAccount, type PluggyItem } from '../pluggy/i.pluggy.client.js';

export const FAKE_PLUGGY_SECRET = 'segredo-de-teste';

/**
 * Aceita qualquer Client ID com o secret {@link FAKE_PLUGGY_SECRET}. Todo item que começa com
 * `item-` existe e tem uma conta corrente (`<item>-bank`) e um cartão (`<item>-card`).
 */
export class FakePluggyClient extends IPluggyClient {
  public authentications = 0;

  public authenticate(clientId: string, clientSecret: string): Promise<string> {
    if (clientSecret !== FAKE_PLUGGY_SECRET) {
      return Promise.reject(new PluggyCredentialsInvalidException());
    }
    this.authentications += 1;
    return Promise.resolve(`api-key-${clientId}`);
  }

  public getItem(_apiKey: string, itemId: string): Promise<PluggyItem> {
    if (!itemId.startsWith('item-')) {
      return Promise.reject(new PluggyItemNotFoundException());
    }
    return Promise.resolve({
      id: itemId,
      status: 'UPDATED',
      executionStatus: 'SUCCESS',
      consentExpiresAt: '2027-11-01T00:00:00.000Z',
      lastUpdatedAt: '2026-11-20T10:00:00.000Z',
    });
  }

  public listAccounts(_apiKey: string, itemId: string): Promise<PluggyAccount[]> {
    return Promise.resolve([
      {
        id: `${itemId}-bank`,
        type: 'BANK',
        subtype: 'CHECKING_ACCOUNT',
        name: 'Conta Corrente',
        number: '0001/12345-6',
        balance: 1234.56,
      },
      {
        id: `${itemId}-card`,
        type: 'CREDIT',
        subtype: 'CREDIT_CARD',
        name: 'Cartão Platinum',
        number: '5555',
        balance: 789.1,
      },
    ]);
  }
}
