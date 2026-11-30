import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  type PeriodReport,
  REPORT_SHARED_OWNER,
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

/** Período longe dos outros testes; os dois usuários só existem aqui. */
describe('Relatórios (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  const tokens: Record<'me' | 'partner', string> = { me: '', partner: '' };
  const ids: Record<string, string> = {};

  const as = (who: 'me' | 'partner', method: 'get' | 'post', path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${tokens[who]}`);

  const report = async (query: string): Promise<PeriodReport> =>
    (await as('me', 'get', `/reports?from=2033-01-01&to=2033-03-01${query}`)).body.data;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['me', 'partner'] as const) {
      const email = `e2e-reports-${who}-${randomUUID()}@example.com`;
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
          nickname: `Conta ${who} ${suffix}`,
          openingBalanceCents: 0,
          openingBalanceDate: '2033-01-01',
        })
      ).body.data.id as string;
    ids['myAccount'] = await account('me', ids['me']!);
    ids['partnerAccount'] = await account('partner', ids['partner']!);
    ids['sharedAccount'] = await account('me', null);

    const categories: CategoryJson[] = (await as('me', 'get', '/categories')).body.data;
    const sub = (name: string) =>
      categories.flatMap((category) => category.subcategories).find((item) => item.name === name)!
        .id;

    const add = (
      who: 'me' | 'partner',
      accountId: string,
      type: TransactionType,
      month: string,
      amountCents: number,
      subcategory: string,
    ) =>
      as(who, 'post', '/transactions').send({
        accountId,
        type,
        transactionDate: `${month.slice(0, 8)}05`,
        referenceMonth: month,
        amountCents,
        description: `${subcategory} ${suffix}`,
        items: [{ subcategoryId: sub(subcategory), amountCents }],
      });

    await add(
      'me',
      ids['myAccount']!,
      TransactionType.INCOME,
      '2033-01-01',
      500_000,
      'Salário Davi',
    );
    await add(
      'me',
      ids['sharedAccount']!,
      TransactionType.EXPENSE,
      '2033-01-01',
      30_000,
      'Mercado',
    );
    await add(
      'me',
      ids['sharedAccount']!,
      TransactionType.EXPENSE,
      '2033-03-01',
      12_000,
      'Mercado',
    );
    await add(
      'partner',
      ids['partnerAccount']!,
      TransactionType.EXPENSE,
      '2033-02-01',
      8_000,
      'Mesada básica',
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('evolução mês a mês, com o mês vazio em zero', async () => {
    const data = await report(`&accountId=${ids['sharedAccount']}`);
    expect(data.months).toEqual(['2033-01-01', '2033-02-01', '2033-03-01']);
    expect(data.totals.map((month) => month.expenseCents)).toEqual([30_000, 0, 12_000]);
  });

  it('despesas por categoria e a mesada da outra pessoa numa linha só (G37)', async () => {
    const data = await report(`&ownerId=${ids['partner']}`);
    expect(data.expenseCategories).toEqual([
      expect.objectContaining({
        name: `Mesada — Josy ${suffix}`,
        totalCents: 8_000,
        subcategories: [],
      }),
    ]);
    expect(data.expenseSeries[0]!.monthly).toEqual([0, 8_000, 0]);

    const byAccount = await report(`&accountId=${ids['partnerAccount']}`);
    expect(byAccount.expenseCategories).toEqual([]);
  });

  it('filtro do casal e receitas por fonte', async () => {
    // Com a conta junto: outras execuções do teste também têm contas do casal no período.
    const shared = await report(
      `&ownerId=${REPORT_SHARED_OWNER}&accountId=${ids['sharedAccount']}`,
    );
    expect(shared.expenseCategories.map((category) => category.totalCents)).toEqual([42_000]);
    const notShared = await report(`&ownerId=${REPORT_SHARED_OWNER}&accountId=${ids['myAccount']}`);
    expect(notShared.incomeSources).toEqual([]);

    const mine = await report(`&ownerId=${ids['me']}`);
    expect(mine.incomeSources).toEqual([
      expect.objectContaining({
        name: 'Salário Davi',
        totalCents: 500_000,
        monthly: [500_000, 0, 0],
      }),
    ]);
  });

  it('valida o período', async () => {
    const reversed = await as('me', 'get', '/reports?from=2033-03-01&to=2033-01-01');
    expect(reversed.status).toBe(400);
    const tooLong = await as('me', 'get', '/reports?from=2030-01-01&to=2033-03-01');
    expect(tooLong.status).toBe(400);
  });
});
