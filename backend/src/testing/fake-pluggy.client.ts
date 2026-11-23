/** Pluggy falso, para testes (não entra no build). */
import { PluggyCredentialsInvalidException } from '../pluggy/exceptions/pluggy-credentials-invalid/pluggy-credentials-invalid.exception.js';
import { PluggyItemNotFoundException } from '../pluggy/exceptions/pluggy-item-not-found/pluggy-item-not-found.exception.js';
import {
  IPluggyClient,
  type PluggyAccount,
  type PluggyBill,
  type PluggyItem,
  type PluggyTransaction,
} from '../pluggy/i.pluggy.client.js';

export const FAKE_PLUGGY_SECRET = 'segredo-de-teste';

/** Transação do Pluggy com o mínimo preenchido (cartão de débito numa conta corrente). */
export function pluggyTransaction(overrides: Partial<PluggyTransaction>): PluggyTransaction {
  return {
    id: 'tx',
    date: '2026-11-20T03:00:00.000Z',
    description: 'Compra',
    amount: -10,
    status: 'POSTED',
    category: 'Shopping',
    categoryId: '08000000',
    operationType: 'PAGAMENTO',
    payer: null,
    receiver: null,
    billForecastDate: null,
    billId: null,
    installmentNumber: null,
    totalInstallments: null,
    purchaseDate: null,
    ...overrides,
  };
}

/**
 * Aceita qualquer Client ID com o secret {@link FAKE_PLUGGY_SECRET}. Todo item que começa com
 * `item-` existe e tem uma conta corrente (`<item>-bank`) e um cartão (`<item>-card`). As
 * transações de cada conta ficam em {@link transactions}, editáveis pelo teste.
 */
export class FakePluggyClient extends IPluggyClient {
  public authentications = 0;
  public itemStatus = 'UPDATED';
  public readonly balances = new Map<string, number>();
  public readonly transactions = new Map<string, PluggyTransaction[]>();
  public readonly bills = new Map<string, PluggyBill[]>();
  public readonly transactionCalls: { accountId: string; dateFrom: string; dateTo: string }[] = [];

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
      status: this.itemStatus,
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
        balance: this.balances.get(`${itemId}-bank`) ?? 1234.56,
      },
      {
        id: `${itemId}-card`,
        type: 'CREDIT',
        subtype: 'CREDIT_CARD',
        name: 'Cartão Platinum',
        number: '5555',
        balance: this.balances.get(`${itemId}-card`) ?? 789.1,
      },
    ]);
  }

  public listTransactions(
    _apiKey: string,
    accountId: string,
    dateFrom: string,
    dateTo: string,
  ): Promise<PluggyTransaction[]> {
    this.transactionCalls.push({ accountId, dateFrom, dateTo });
    return Promise.resolve(this.transactions.get(accountId) ?? []);
  }

  public listBills(_apiKey: string, accountId: string): Promise<PluggyBill[]> {
    return Promise.resolve(this.bills.get(accountId) ?? []);
  }
}
