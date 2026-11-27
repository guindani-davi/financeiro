import { randomUUID } from 'node:crypto';
import {
  AccountType,
  AllowanceKind,
  type AllowanceSummary,
  type BudgetMonth,
  BudgetSource,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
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

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

interface CategoryJson {
  id: string;
  name: string;
  subcategories: { id: string; name: string }[];
}

describe('Mesadas (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  // Um mês sorteado e o seguinte, longe dos outros testes.
  const year = 2100 + Math.floor(Math.random() * 500);
  const first = `${year}-01-01`;
  const second = `${year}-02-01`;
  const users: Record<'ana' | 'bia', { id: string; token: string }> = {
    ana: { id: '', token: '' },
    bia: { id: '', token: '' },
  };
  const category: Record<string, string> = {};
  const sub: Record<string, string> = {};
  let accountId: string;

  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'put', path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${users[who].token}`);

  const summary = async (who: 'ana' | 'bia', month: string): Promise<AllowanceSummary> => {
    const response = await as(who, 'get', `/allowances/summary?referenceMonth=${month}`);
    expect(response.status).toBe(200);
    return response.body.data;
  };
  const personIn = (data: AllowanceSummary, who: 'ana' | 'bia') =>
    data.people.find((person) => person.userId === users[who].id)!;

  const allowance = (by: 'ana' | 'bia', of: 'ana' | 'bia', kind: AllowanceKind, cents: number) =>
    as(by, 'post', '/allowances').send({
      userId: users[of].id,
      kind,
      validFrom: first,
      amountCents: cents,
    });

  const spend = (month: string, cents: number, subcategory: string) =>
    as('ana', 'post', '/transactions').send({
      accountId,
      type: TransactionType.EXPENSE,
      transactionDate: month.replace(/01$/, '10'),
      referenceMonth: month,
      amountCents: cents,
      description: `Mesada ${suffix}`,
      items: [{ subcategoryId: sub[subcategory], amountCents: cents }],
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-allowances-${who}-${randomUUID()}@example.com`;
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
        institutionId: ITAU,
        type: AccountType.CHECKING,
        nickname: `Conta ${suffix}`,
        openingBalanceCents: 0,
        openingBalanceDate: '2026-01-01',
      })
    ).body.data.id;

    const categories: CategoryJson[] = (await as('ana', 'get', '/categories')).body.data;
    for (const item of categories) {
      category[item.name] = item.id;
      for (const subcategory of item.subcategories) {
        sub[`${item.name}/${subcategory.name}`] = subcategory.id;
      }
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('os dois definem os valores; sobra zera no estouro e acumula', async () => {
    expect((await allowance('bia', 'ana', AllowanceKind.BASIC, 50_000)).status).toBe(204);
    expect((await allowance('ana', 'ana', AllowanceKind.EXTRA, 20_000)).status).toBe(204);
    expect((await allowance('ana', 'bia', AllowanceKind.BASIC, 40_000)).status).toBe(204);

    // Janeiro: estoura (90 de 70). Fevereiro: gasta 30 de 70.
    await spend(first, 90_000, 'Mesada/Mesada extra');
    await spend(second, 20_000, 'Mesada/Mesada básica');
    await spend(second, 10_000, 'Mesada/Mesada extra');

    const ana = personIn(await summary('ana', second), 'ana');
    expect(ana).toMatchObject({
      isViewer: true,
      basicCents: 50_000,
      extraCents: 20_000,
      allowanceCents: 70_000,
      spentCents: 30_000,
      remainingCents: 40_000,
      accumulatedCents: 40_000,
    });
    expect(ana.history.map((month) => month.surplusCents)).toEqual([40_000, 0]);
    expect(ana.bySubcategory.map((item) => item.name).sort()).toEqual([
      'Mesada básica',
      'Mesada extra',
    ]);
  });

  it('a outra pessoa vê só os totais (P2)', async () => {
    const anaAsSeenByBia = personIn(await summary('bia', second), 'ana');
    expect(anaAsSeenByBia).toMatchObject({
      isViewer: false,
      allowanceCents: 70_000,
      spentCents: 30_000,
      bySubcategory: [],
    });
  });

  it('no orçamento, a mesada vem da soma das mesadas', async () => {
    const response = await as('bia', 'get', `/budget/months/${second}`);
    expect(response.status).toBe(200);
    const allowanceCategory = (response.body.data as BudgetMonth).categories.find(
      (item) => item.categoryId === category['Mesada'],
    )!;
    expect(allowanceCategory.source).toBe(BudgetSource.ALLOWANCES);
    // Soma de todos os usuários ativos do banco local: ao menos as duas deste teste.
    expect(allowanceCategory.budgetedCents).toBeGreaterThanOrEqual(110_000);
  });
});
