import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  HistoryAction,
  type HistoryEvent,
  type Transaction,
  TransactionType,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

const PASSWORD = 'senha-de-teste-bem-longa';
const NUBANK = '019ab000-0000-7000-8000-000000000001';

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

interface CategoryJson {
  subcategories: { id: string; name: string }[];
}

describe('Histórico no registro (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  const tokens: Record<'me' | 'partner', string> = { me: '', partner: '' };
  const ids: Record<string, string> = {};
  let sub: (name: string) => string;

  const as = (who: 'me' | 'partner', method: 'get' | 'post' | 'put', path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${tokens[who]}`);

  const history = async (who: 'me' | 'partner', path: string): Promise<HistoryEvent[]> =>
    (await as(who, 'get', `/history/${path}`)).body.data;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['me', 'partner'] as const) {
      const email = `e2e-history-${who}-${randomUUID()}@example.com`;
      const user = await app
        .get(IUsersService)
        .create(
          { name: `${who === 'me' ? 'Davi' : 'Josy'} ${suffix}`, email, password: PASSWORD },
          null,
        );
      ids[who] = user.id;
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      tokens[who] = login.body.data.accessToken;
    }
    const account = async (who: 'me' | 'partner', ownerId: string | null) =>
      (
        await as(who, 'post', '/accounts').send({
          ownerId,
          institutionId: NUBANK,
          type: AccountType.CHECKING,
          nickname: `Histórico ${who} ${suffix}`,
          openingBalanceCents: 0,
          openingBalanceDate: '2026-01-01',
        })
      ).body.data.id as string;
    ids['shared'] = await account('me', null);
    ids['partnerAccount'] = await account('partner', ids['partner']!);

    const categories: CategoryJson[] = (await as('me', 'get', '/categories')).body.data;
    sub = (name) =>
      categories.flatMap((category) => category.subcategories).find((item) => item.name === name)!
        .id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('criar e editar: quem, quando e o que mudou, num evento por gravação', async () => {
    const created: Transaction = (
      await as('me', 'post', '/transactions').send({
        accountId: ids['shared'],
        type: TransactionType.EXPENSE,
        transactionDate: '2026-11-20',
        referenceMonth: '2026-11-01',
        amountCents: 1_500,
        description: `Feira ${suffix}`,
        items: [{ subcategoryId: sub('Mercado'), amountCents: 1_500 }],
      })
    ).body.data;
    await as('partner', 'put', `/transactions/${created.id}`).send({
      accountId: ids['shared'],
      type: TransactionType.EXPENSE,
      transactionDate: '2026-11-20',
      referenceMonth: '2026-11-01',
      amountCents: 1_500,
      description: `Feira grande ${suffix}`,
      items: [{ id: created.items[0]!.id, subcategoryId: sub('Mercado'), amountCents: 1_500 }],
      updatedAt: created.updatedAt,
    });

    const events = await history('me', `transaction/${created.id}`);
    expect(events.map((event) => [event.userName, event.action])).toEqual([
      [`Josy ${suffix}`, HistoryAction.UPDATED],
      [`Davi ${suffix}`, HistoryAction.CREATED],
    ]);
    expect(events[0]!.changes).toEqual([
      { subject: 'Descrição', before: `Feira ${suffix}`, after: `Feira grande ${suffix}` },
    ]);
    expect(events[1]!.changes).toContainEqual(
      expect.objectContaining({ subject: 'Item Mercado', before: null }),
    );
  });

  it('na conta do outro, a mesada sai do histórico e o valor também (G37)', async () => {
    const mixed: Transaction = (
      await as('partner', 'post', '/transactions').send({
        accountId: ids['partnerAccount'],
        type: TransactionType.EXPENSE,
        transactionDate: '2026-11-21',
        referenceMonth: '2026-11-01',
        amountCents: 3_000,
        description: `Misto ${suffix}`,
        items: [
          { subcategoryId: sub('Mercado'), amountCents: 1_000 },
          { subcategoryId: sub('Mesada básica'), amountCents: 2_000 },
        ],
      })
    ).body.data;

    const mine = await history('me', `transaction/${mixed.id}`);
    const subjects = mine.flatMap((event) => event.changes.map((change) => change.subject));
    expect(subjects).toContain('Item Mercado');
    expect(subjects).not.toContain('Item Mesada básica');
    expect(subjects).not.toContain('Valor');

    const owner = await history('partner', `transaction/${mixed.id}`);
    const ownerSubjects = owner.flatMap((event) => event.changes.map((change) => change.subject));
    expect(ownerSubjects).toContain('Item Mesada básica');
    expect(ownerSubjects).toContain('Valor');

    const onlyPrivate: Transaction = (
      await as('partner', 'post', '/transactions').send({
        accountId: ids['partnerAccount'],
        type: TransactionType.EXPENSE,
        transactionDate: '2026-11-21',
        referenceMonth: '2026-11-01',
        amountCents: 2_000,
        description: `Segredo ${suffix}`,
        items: [{ subcategoryId: sub('Mesada básica'), amountCents: 2_000 }],
      })
    ).body.data;
    const hidden = await as('me', 'get', `/history/transaction/${onlyPrivate.id}`);
    expect(hidden.status).toBe(404);
  });

  it('conta e tipo inválido', async () => {
    const events = await history('me', `account/${ids['shared']}`);
    expect(events[0]).toMatchObject({ action: HistoryAction.CREATED });
    expect(events[0]!.changes).toContainEqual({ subject: 'Dono', before: null, after: 'Casal' });
    const invalid = await as('me', 'get', `/history/nada/${ids['shared']}`);
    expect(invalid.status).toBe(400);
  });
});
