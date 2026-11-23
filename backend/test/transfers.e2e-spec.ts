import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  DomainExceptionCode,
  TransactionType,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

const PASSWORD = 'senha-de-teste-bem-longa';
const ITAU = '019ab000-0000-7000-8000-000000000002';

type Who = 'ana' | 'bia';
type Method = 'get' | 'post' | 'put' | 'delete';

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

describe('Transferências (e2e, Supabase local)', () => {
  let app: NestExpressApplication;
  const tokens: Record<Who, string> = { ana: '', bia: '' };
  const accounts: Record<Who, string> = { ana: '', bia: '' };
  const suffix = randomUUID().slice(0, 6);

  const as = (who: Who, method: Method, path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${tokens[who]}`);

  const pix = (from: string, to: string, amountCents = 25_000) => ({
    fromAccountId: from,
    toAccountId: to,
    amountCents,
    transactionDate: '2026-11-15',
    referenceMonth: '2026-11-01',
    description: 'Pix',
  });

  async function balance(who: Who): Promise<number> {
    return (await as(who, 'get', `/accounts/${accounts[who]}`)).body.data.balanceCents;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-${who}-${randomUUID()}@example.com`;
      const user = await app
        .get(IUsersService)
        .create({ name: `${who} ${suffix}`, email, password: PASSWORD }, null);
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      tokens[who] = login.body.data.accessToken;
      const account = await as(who, 'post', '/accounts').send({
        ownerId: user.id,
        institutionId: ITAU,
        type: AccountType.CHECKING,
        nickname: `Conta ${who} ${suffix}`,
        openingBalanceCents: 100_000,
        openingBalanceDate: '2026-11-01',
      });
      accounts[who] = account.body.data.id;
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('a Bia faz um Pix para a conta da Ana: sai de uma, entra na outra', async () => {
    const created = await as('bia', 'post', '/transfers').send(pix(accounts.bia, accounts.ana));
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      fromAccountId: accounts.bia,
      toAccountId: accounts.ana,
      amountCents: 25_000,
    });
    expect(await balance('bia')).toBe(75_000);
    expect(await balance('ana')).toBe(125_000);

    const anaList = await as('ana', 'get', `/transactions?accountId=${accounts.ana}`);
    expect(anaList.body.data.items[0]).toMatchObject({
      type: TransactionType.TRANSFER,
      amountCents: 25_000,
      transferId: created.body.data.id,
    });
  });

  it('qualquer um dos dois edita (G1), com optimistic locking', async () => {
    const created = (await as('bia', 'post', '/transfers').send(pix(accounts.bia, accounts.ana)))
      .body.data;

    const byAna = await as('ana', 'put', `/transfers/${created.id}`).send({
      ...pix(accounts.bia, accounts.ana, 30_000),
      updatedAt: created.updatedAt,
    });
    expect(byAna.status).toBe(200);
    expect(byAna.body.data.amountCents).toBe(30_000);

    const stale = await as('bia', 'put', `/transfers/${created.id}`).send({
      ...pix(accounts.bia, accounts.ana, 1_000),
      updatedAt: created.updatedAt,
    });
    expect(stale.status).toBe(409);
  });

  it('excluir arquiva as duas pontas', async () => {
    const before = await balance('ana');
    const created = (await as('ana', 'post', '/transfers').send(pix(accounts.ana, accounts.bia)))
      .body.data;
    expect(await balance('ana')).toBe(before - 25_000);

    const removed = await as(
      'bia',
      'delete',
      `/transfers/${created.id}?updatedAt=${encodeURIComponent(created.updatedAt)}`,
    );
    expect(removed.status).toBe(204);
    expect(await balance('ana')).toBe(before);
    expect((await as('ana', 'get', `/transfers/${created.id}`)).status).toBe(404);
  });

  it('recusa origem e destino iguais e data antes do saldo inicial', async () => {
    const same = await as('ana', 'post', '/transfers').send(pix(accounts.ana, accounts.ana));
    expect(same.body.error).toBe(DomainExceptionCode.TRANSFER_SAME_ACCOUNT);

    const early = await as('ana', 'post', '/transfers').send({
      ...pix(accounts.ana, accounts.bia),
      transactionDate: '2026-10-31',
    });
    expect(early.body.error).toBe(DomainExceptionCode.TRANSACTION_BEFORE_OPENING_BALANCE);
  });

  it('a rota de transações não edita uma ponta sozinha', async () => {
    const created = (await as('ana', 'post', '/transfers').send(pix(accounts.ana, accounts.bia)))
      .body.data;
    const response = await as(
      'ana',
      'delete',
      `/transactions/${created.outgoingTransactionId}?updatedAt=${encodeURIComponent(created.updatedAt)}`,
    );
    expect(response.status).toBe(400);
  });
});
