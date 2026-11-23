import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CardBillStatus,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  type CardSummary,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IPluggyClient } from '../src/pluggy/i.pluggy.client.js';
import {
  FAKE_PLUGGY_SECRET,
  FakePluggyClient,
  pluggyTransaction,
} from '../src/testing/fake-pluggy.client.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

const PASSWORD = 'senha-de-teste-bem-longa';
const NUBANK = '019ab000-0000-7000-8000-000000000001';

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

describe('Faturas e parcelamentos do cartão (e2e, Pluggy falso)', () => {
  let app: NestExpressApplication;
  const pluggy = new FakePluggyClient();
  const suffix = randomUUID().slice(0, 8);
  const itemId = `item-${randomUUID()}`;
  const card = `${itemId}-card`;
  const users: Record<'ana' | 'bia', { id: string; token: string }> = {
    ana: { id: '', token: '' },
    bia: { id: '', token: '' },
  };
  let cardId: string;
  let checkingId: string;

  const api = () => request(app.getHttpServer());
  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'put', path: string) =>
    api()[method](`/api${path}`).set('Authorization', `Bearer ${users[who].token}`);
  const summary = async (who: 'ana' | 'bia'): Promise<CardSummary> =>
    (await as(who, 'get', `/accounts/${cardId}/card-summary`)).body.data;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IPluggyClient)
      .useValue(pluggy)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-cards-${who}-${randomUUID()}@example.com`;
      const user = await app
        .get(IUsersService)
        .create({ name: `E2E ${who} ${suffix}`, email, password: PASSWORD }, null);
      const login = await api()
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      users[who] = { id: user.id, token: login.body.data.accessToken };
    }

    await as('ana', 'put', '/open-finance/credentials').send({
      clientId: `client-${suffix}`,
      clientSecret: FAKE_PLUGGY_SECRET,
    });
    const connectionId = (
      await as('ana', 'post', '/open-finance/connections').send({
        externalItemId: itemId,
        institutionId: NUBANK,
      })
    ).body.data.id;
    const account = (type: AccountType, nickname: string) =>
      as('ana', 'post', '/accounts').send({
        ownerId: users.ana.id,
        institutionId: NUBANK,
        type,
        nickname: `${nickname} ${suffix}`,
        openingBalanceCents: 0,
        openingBalanceDate: '2026-08-01',
      });
    cardId = (await account(AccountType.CREDIT_CARD, 'Cartão')).body.data.id;
    checkingId = (await account(AccountType.CHECKING, 'Conta')).body.data.id;
    await as('ana', 'put', `/open-finance/connections/${connectionId}/links`).send({
      links: [{ externalId: card, accountId: cardId }],
    });

    pluggy.bills.set(card, [
      {
        id: 'bill-out',
        dueDate: '2026-10-10T03:00:00.000Z',
        closingDate: '2026-10-03T03:00:00.000Z',
        totalAmount: 500,
        minimumPaymentAmount: 75,
        paidAmount: 500,
      },
      {
        id: 'bill-nov',
        dueDate: '2026-11-10T03:00:00.000Z',
        closingDate: '2026-11-03T03:00:00.000Z',
        totalAmount: 800,
        minimumPaymentAmount: 120,
        paidAmount: 0,
      },
    ]);
    pluggy.transactions.set(card, [
      pluggyTransaction({
        id: `${card}-p2`,
        date: '2026-10-08T15:00:00Z',
        amount: 100,
        description: 'LOJA X PARC 02/10',
        billId: 'bill-nov',
        installmentNumber: 2,
        totalInstallments: 10,
        purchaseDate: '2026-08-10T15:00:00Z',
      }),
      pluggyTransaction({
        id: `${card}-p3`,
        date: '2026-11-08T15:00:00Z',
        amount: 100,
        description: 'LOJA X PARC 03/10',
        installmentNumber: 3,
        totalInstallments: 10,
        purchaseDate: '2026-08-10T15:00:00Z',
        billForecastDate: '2026-12-10',
      }),
    ]);
    const sync = await as('ana', 'post', `/open-finance/connections/${connectionId}/sync`);
    expect(sync.body.data.inserted).toBe(2);
  });

  afterAll(async () => {
    await app.close();
  });

  it('mostra as faturas, as compras parceladas e o saldo comprometido para a dona', async () => {
    const data = await summary('ana');
    expect(data.bills).toEqual([
      expect.objectContaining({
        referenceMonth: '2026-11-01',
        dueDate: '2026-11-10',
        closingDate: '2026-11-03',
        totalCents: 80_000,
        paidCents: 0,
        status: CardBillStatus.UNPAID,
      }),
      expect.objectContaining({
        referenceMonth: '2026-10-01',
        totalCents: 50_000,
        status: CardBillStatus.PAID,
      }),
    ]);
    expect(data.installments).toEqual([
      {
        description: 'LOJA X',
        purchaseDate: '2026-08-10',
        installmentCount: 10,
        lastInstallmentNumber: 3,
        installmentCents: 10_000,
        remainingCount: 7,
        remainingCents: 70_000,
      },
    ]);
    expect(data.committedFutureCents).toBe(70_000);
  });

  it('a outra pessoa vê faturas e total, mas não as compras', async () => {
    const data = await summary('bia');
    expect(data.bills).toHaveLength(2);
    expect(data.installments).toEqual([]);
    expect(data.committedFutureCents).toBe(70_000);
  });

  it('a lista de lançamentos mostra a parcela; conta corrente não tem resumo de cartão', async () => {
    const list = await as('ana', 'get', `/transactions?accountId=${cardId}`);
    expect(
      list.body.data.items.map((item: { installmentNumber: number }) => item.installmentNumber),
    ).toEqual(expect.arrayContaining([2, 3]));

    const checking = await as('ana', 'get', `/accounts/${checkingId}/card-summary`);
    expect(checking.status).toBe(400);
  });
});
