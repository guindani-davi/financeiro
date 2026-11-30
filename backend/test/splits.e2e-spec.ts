import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  DomainExceptionCode,
  type MonthDashboard,
  type Person,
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
  name: string;
  subcategories: { id: string; name: string }[];
}

describe('Pessoas e rateio (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  // Um mês só deste teste, para conferir os totais do painel.
  const year = 2600 + Math.floor(Math.random() * 300);
  const month = `${year}-05-01`;
  const users: Record<'ana' | 'bia', { id: string; token: string }> = {
    ana: { id: '', token: '' },
    bia: { id: '', token: '' },
  };
  const sub: Record<string, string> = {};
  let accountId: string;
  let father: Person;
  let mother: Person;

  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'patch' | 'put', path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${users[who].token}`);

  const expense = (items: unknown[], amountCents: number) =>
    as('ana', 'post', '/transactions').send({
      accountId,
      type: TransactionType.EXPENSE,
      transactionDate: month.replace(/01$/, '10'),
      referenceMonth: month,
      amountCents,
      description: `Gato ${suffix}`,
      items,
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-splits-${who}-${randomUUID()}@example.com`;
      const user = await app
        .get(IUsersService)
        .create({ name: `E2E ${who} ${suffix}`, email, password: PASSWORD }, null);
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      users[who] = { id: user.id, token: login.body.data.accessToken };
    }

    accountId = (
      await as('ana', 'post', '/accounts').send({
        ownerId: users.ana.id,
        institutionId: NUBANK,
        type: AccountType.CHECKING,
        nickname: `Conta ${suffix}`,
        openingBalanceCents: 0,
        openingBalanceDate: '2026-08-01',
      })
    ).body.data.id;

    const categories: CategoryJson[] = (await as('ana', 'get', '/categories')).body.data;
    for (const category of categories) {
      for (const subcategory of category.subcategories) {
        sub[`${category.name}/${subcategory.name}`] = subcategory.id;
      }
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('cadastra pessoas (do casal) e valida o documento', async () => {
    const invalid = await as('ana', 'post', '/people').send({
      name: `Pai ${suffix}`,
      document: '123',
      pixKey: null,
      notes: null,
    });
    expect(invalid.status).toBe(400);

    father = (
      await as('ana', 'post', '/people').send({
        name: `Pai ${suffix}`,
        document: '123.456.789-09',
        pixKey: null,
        notes: null,
      })
    ).body.data;
    expect(father.document).toBe('12345678909');
    mother = (
      await as('bia', 'post', '/people').send({
        name: `Mãe ${suffix}`,
        document: null,
        pixKey: null,
        notes: null,
      })
    ).body.data;

    const listed = (await as('bia', 'get', '/people')).body.data as Person[];
    expect(listed.map((person) => person.id)).toEqual(
      expect.arrayContaining([father.id, mother.id]),
    );
  });

  it('divide o item; o painel conta só a parte do casal (G22)', async () => {
    const created = await expense(
      [
        {
          subcategoryId: sub['Pet Shop/Remédios'],
          amountCents: 90_000,
          shares: [
            { personId: father.id, expectedAmountCents: 30_000 },
            { personId: mother.id, expectedAmountCents: 30_000 },
          ],
        },
      ],
      90_000,
    );
    expect(created.status).toBe(201);
    expect(created.body.data.items[0].shares).toEqual([
      { personId: father.id, expectedAmountCents: 30_000 },
      { personId: mother.id, expectedAmountCents: 30_000 },
    ]);

    // A Bia vê o rateio (não é mesada).
    const seen = await as('bia', 'get', `/transactions/${created.body.data.id}`);
    expect(seen.body.data.items[0].shares).toHaveLength(2);

    const dashboard = (await as('ana', 'get', `/dashboard?referenceMonth=${month}`)).body
      .data as MonthDashboard;
    const pets = dashboard.expenseCategories.find((item) => item.name === 'Pet Shop');
    expect(pets?.totalCents).toBe(30_000);
  });

  it('recusa rateio na mesada e partes acima do item', async () => {
    const allowance = await expense(
      [
        {
          subcategoryId: sub['Mesada/Mesada básica'],
          amountCents: 10_000,
          shares: [{ personId: father.id, expectedAmountCents: 5_000 }],
        },
      ],
      10_000,
    );
    expect(allowance.status).toBe(422);
    expect(allowance.body.error).toBe(DomainExceptionCode.SPLIT_SHARES_INVALID);

    const tooMuch = await expense(
      [
        {
          subcategoryId: sub['Alimentação/Mercado'],
          amountCents: 10_000,
          shares: [{ personId: father.id, expectedAmountCents: 10_001 }],
        },
      ],
      10_000,
    );
    expect(tooMuch.status).toBe(422);
  });
});
