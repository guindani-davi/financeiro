import { randomUUID } from 'node:crypto';
import {
  AccountType,
  BankStatus,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  ConnectionStatus,
  ReviewStatus,
  SyncStatus,
  TransactionSource,
  TransactionType,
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

describe('Open Finance: sincronização (e2e, Pluggy falso)', () => {
  let app: NestExpressApplication;
  const pluggy = new FakePluggyClient();
  const suffix = randomUUID().slice(0, 8);
  const itemId = `item-${randomUUID()}`;
  const bank = `${itemId}-bank`;
  const card = `${itemId}-card`;
  const users: Record<'ana' | 'bia', { id: string; token: string }> = {
    ana: { id: '', token: '' },
    bia: { id: '', token: '' },
  };
  let connectionId: string;
  let checkingId: string;
  let cardId: string;

  const api = () => request(app.getHttpServer());
  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'put', path: string) =>
    api()[method](`/api${path}`).set('Authorization', `Bearer ${users[who].token}`);
  const sync = () => as('ana', 'post', `/open-finance/connections/${connectionId}/sync`);
  const listOf = (who: 'ana' | 'bia', accountId: string) =>
    as(who, 'get', `/transactions?accountId=${accountId}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IPluggyClient)
      .useValue(pluggy)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-ofs-${who}-${randomUUID()}@example.com`;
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
    const connection = await as('ana', 'post', '/open-finance/connections').send({
      externalItemId: itemId,
      institutionId: NUBANK,
    });
    connectionId = connection.body.data.id;

    const account = (type: AccountType, nickname: string, openingBalanceCents: number) =>
      as('ana', 'post', '/accounts').send({
        ownerId: users.ana.id,
        institutionId: NUBANK,
        type,
        nickname: `${nickname} ${suffix}`,
        openingBalanceCents,
        openingBalanceDate: '2026-11-01',
      });
    checkingId = (await account(AccountType.CHECKING, 'Conta', 100_000)).body.data.id;
    cardId = (await account(AccountType.CREDIT_CARD, 'Cartão', 0)).body.data.id;
    const links = await as('ana', 'put', `/open-finance/connections/${connectionId}/links`).send({
      links: [
        { externalId: bank, accountId: checkingId },
        { externalId: card, accountId: cardId },
      ],
    });
    expect(links.status).toBe(200);

    pluggy.transactions.set(bank, [
      pluggyTransaction({ id: `${bank}-1`, date: '2026-11-05T15:00:00.000Z', amount: -50 }),
      pluggyTransaction({
        id: `${bank}-2`,
        date: '2026-11-06T15:00:00.000Z',
        amount: 200,
        description: 'PIX RECEBIDO',
        operationType: 'PIX',
        payer: { name: 'Fulano', documentType: 'CPF', document: '***.456.789-**' },
      }),
      pluggyTransaction({
        id: `${bank}-3`,
        date: '2026-11-07T15:00:00.000Z',
        amount: -30,
        status: 'PENDING',
      }),
      // Antes do saldo inicial: não entra (G10).
      pluggyTransaction({ id: `${bank}-old`, date: '2026-11-01T15:00:00.000Z', amount: -999 }),
    ]);
    pluggy.transactions.set(card, [
      pluggyTransaction({
        id: `${card}-1`,
        date: '2026-11-08T15:00:00.000Z',
        amount: 80,
        billForecastDate: '2026-12-10',
      }),
    ]);
    // Saldos do banco que batem com o app depois da importação.
    pluggy.balances.set(bank, 1120);
    pluggy.balances.set(card, 80);
  });

  afterAll(async () => {
    await app.close();
  });

  it('importa as transações das contas vinculadas, a partir do dia seguinte ao saldo inicial', async () => {
    const response = await sync();
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: SyncStatus.SUCCESS,
      inserted: 4,
      updated: 0,
      canceled: 0,
      divergences: [],
      error: null,
    });
    expect(pluggy.transactionCalls).toContainEqual(
      expect.objectContaining({ accountId: bank, dateFrom: '2026-11-02' }),
    );

    const list = await listOf('ana', checkingId);
    expect(list.body.data.total).toBe(3);
    const pix = list.body.data.items.find(
      (item: { description: string }) => item.description === 'PIX RECEBIDO',
    );
    expect(pix).toMatchObject({
      type: TransactionType.INCOME,
      amountCents: 20_000,
      source: TransactionSource.OPEN_FINANCE,
      bankStatus: BankStatus.POSTED,
      reviewStatus: ReviewStatus.PENDING,
      items: [],
    });

    const cardList = await listOf('ana', cardId);
    expect(cardList.body.data.items[0]).toMatchObject({
      amountCents: -8_000,
      referenceMonth: '2026-12-01',
      type: TransactionType.EXPENSE,
    });

    const checking = await as('ana', 'get', `/accounts/${checkingId}`);
    expect(checking.body.data.balanceCents).toBe(112_000);
  });

  it('a caixa de entrada é só da dona (G13)', async () => {
    const list = await listOf('bia', checkingId);
    expect(list.body.data.total).toBe(0);

    const mine = await listOf('ana', checkingId);
    const detail = await as('bia', 'get', `/transactions/${mine.body.data.items[0].id}`);
    expect(detail.status).toBe(404);

    const forbidden = await as('bia', 'post', `/open-finance/connections/${connectionId}/sync`);
    expect(forbidden.status).toBe(404);
  });

  it('sincronizar de novo não duplica (G11)', async () => {
    const response = await sync();
    expect(response.body.data).toMatchObject({ inserted: 0, updated: 0, canceled: 0 });
    expect((await listOf('ana', checkingId)).body.data.total).toBe(3);
  });

  it('a pendente que some do banco é cancelada e o saldo diverge (G10, G12)', async () => {
    pluggy.transactions.set(
      bank,
      (pluggy.transactions.get(bank) ?? []).filter((tx) => tx.id !== `${bank}-3`),
    );
    const response = await sync();
    expect(response.body.data).toMatchObject({
      inserted: 0,
      canceled: 1,
      divergences: [{ accountId: checkingId, appBalanceCents: 115_000, bankBalanceCents: 112_000 }],
    });
    expect((await listOf('ana', checkingId)).body.data.total).toBe(2);

    const connections = await as('ana', 'get', '/open-finance/connections');
    expect(connections.body.data[0]).toMatchObject({
      status: ConnectionStatus.ACTIVE,
      lastSyncedAt: expect.any(String),
      lastError: null,
      lastRun: { status: SyncStatus.SUCCESS, canceled: 1 },
    });
  });

  it('item com erro no Pluggy: a conexão fica com erro e nada é importado', async () => {
    pluggy.itemStatus = 'LOGIN_ERROR';
    try {
      const response = await sync();
      expect(response.body.data).toMatchObject({
        status: SyncStatus.ERROR,
        inserted: 0,
        error: expect.stringContaining('Meu Pluggy'),
      });
      const connections = await as('ana', 'get', '/open-finance/connections');
      expect(connections.body.data[0]).toMatchObject({
        status: ConnectionStatus.ERROR,
        lastError: expect.stringContaining('Meu Pluggy'),
      });
    } finally {
      pluggy.itemStatus = 'UPDATED';
    }
    const recovered = await sync();
    expect(recovered.body.data.status).toBe(SyncStatus.SUCCESS);
  });

  it('o cron exige o CRON_SECRET e sincroniza todas as conexões', async () => {
    expect((await api().get('/api/jobs/open-finance-sync')).status).toBe(401);
    expect(
      (await api().get('/api/jobs/open-finance-sync').set('Authorization', 'Bearer errado')).status,
    ).toBe(401);

    const response = await api()
      .get('/api/jobs/open-finance-sync')
      .set('Authorization', `Bearer ${process.env['CRON_SECRET']}`);
    expect(response.status).toBe(200);
    expect(response.body.data.connections).toBeGreaterThanOrEqual(1);
    expect(response.body.data.succeeded).toBeGreaterThanOrEqual(1);
  });
});
