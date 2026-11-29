import { randomUUID } from 'node:crypto';
import {
  type Account,
  AccountType,
  type BackfillAccountResult,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  type Transaction,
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

/** `AAAA-MM-DD` de hoje − `days`. */
function daysAgo(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

describe('Open Finance: recuar o início da importação (e2e)', () => {
  let app: NestExpressApplication;
  const pluggy = new FakePluggyClient();
  const suffix = randomUUID().slice(0, 8);
  const itemId = `item-${randomUUID()}`;
  const bank = `${itemId}-bank`;
  const openingDate = daysAgo(5);
  let token: string;
  let accountId: string;
  let connectionId: string;

  const as = (method: 'get' | 'post' | 'put', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  const account = async (): Promise<Account> =>
    ((await as('get', '/accounts')).body.data as Account[]).find((item) => item.id === accountId)!;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IPluggyClient)
      .useValue(pluggy)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-backfill-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E recuo ${suffix}`, email, password: PASSWORD }, null);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;

    accountId = (
      await as('post', '/accounts').send({
        ownerId: user.id,
        institutionId: NUBANK,
        type: AccountType.CHECKING,
        nickname: `Conta ${suffix}`,
        openingBalanceCents: 100_000,
        openingBalanceDate: openingDate,
      })
    ).body.data.id;
    await as('put', '/open-finance/credentials').send({
      clientId: `client-${suffix}`,
      clientSecret: FAKE_PLUGGY_SECRET,
    });
    connectionId = (
      await as('post', '/open-finance/connections').send({
        externalItemId: itemId,
        institutionId: NUBANK,
      })
    ).body.data.id;
    await as('put', `/open-finance/connections/${connectionId}/links`).send({
      links: [{ externalId: bank, accountId }],
    });

    // No dia do saldo inicial (já dentro dele) e antes; e uma depois.
    pluggy.transactions.set(bank, [
      pluggyTransaction({
        id: `${bank}-amazon`,
        date: `${openingDate}T15:00:00Z`,
        description: `AMAZON ${suffix}`,
        amount: -30.08,
      }),
      pluggyTransaction({
        id: `${bank}-pix`,
        date: `${daysAgo(12)}T15:00:00Z`,
        description: `PIX ${suffix}`,
        amount: 200,
      }),
      pluggyTransaction({
        id: `${bank}-depois`,
        date: `${daysAgo(2)}T15:00:00Z`,
        description: `PADARIA ${suffix}`,
        amount: -50,
      }),
    ]);
    await as('post', `/open-finance/connections/${connectionId}/sync`);
  });

  afterAll(async () => {
    await app.close();
  });

  it('a primeira sincronização importa só depois do saldo inicial', async () => {
    const items: Transaction[] = (await as('get', `/transactions?accountId=${accountId}`)).body.data
      .items;
    expect(items.map((item) => item.amountCents)).toEqual([-5_000]);
    expect((await account()).balanceCents).toBe(95_000);
  });

  it('recusa recuar para depois do início atual', async () => {
    const response = await as('post', `/open-finance/accounts/${accountId}/backfill`).send({
      fromDate: daysAgo(1),
    });
    expect(response.status).toBe(400);
  });

  it('recuar traz o que faltou e mantém o saldo de hoje', async () => {
    const fromDate = daysAgo(20);
    const response = await as('post', `/open-finance/accounts/${accountId}/backfill`).send({
      fromDate,
    });
    expect(response.status).toBe(200);
    const result = response.body.data as BackfillAccountResult;
    expect(result.inserted).toBe(2);
    expect(result.openingBalanceDate).toBe(daysAgo(21));
    // 1000,00 − (200,00 − 30,08)
    expect(result.openingBalanceCents).toBe(100_000 - (20_000 - 3_008));

    const items: Transaction[] = (await as('get', `/transactions?accountId=${accountId}`)).body.data
      .items;
    expect(items.map((item) => item.amountCents).sort((a, b) => a - b)).toEqual([
      -5_000, -3_008, 20_000,
    ]);
    const after = await account();
    expect(after.balanceCents).toBe(95_000);
    expect(after.openingBalanceDate).toBe(daysAgo(21));
  });
});
