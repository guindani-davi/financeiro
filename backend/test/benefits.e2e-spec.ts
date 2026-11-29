import { randomUUID } from 'node:crypto';
import {
  AccountType,
  type BudgetMonth,
  BudgetScope,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  type MonthDashboard,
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
  id: string;
  name: string;
  subcategories: { id: string; name: string }[];
}

describe('Benefícios (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  // Um mês só deste teste.
  const year = 2600 + Math.floor(Math.random() * 300);
  const month = `${year}-03-01`;
  let token: string;
  let food: CategoryJson;

  const as = (method: 'get' | 'post', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-benefits-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E benefícios ${suffix}`, email, password: PASSWORD }, null);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;

    const account = async (type: AccountType, nickname: string): Promise<string> =>
      (
        await as('post', '/accounts').send({
          ownerId: user.id,
          institutionId: NUBANK,
          type,
          nickname: `${nickname} ${suffix}`,
          openingBalanceCents: 0,
          openingBalanceDate: '2026-08-01',
        })
      ).body.data.id;
    const caju = await account(AccountType.BENEFIT, 'Caju');
    const checking = await account(AccountType.CHECKING, 'Conta');

    const categories: CategoryJson[] = (await as('get', '/categories')).body.data;
    food = categories.find((category) => category.name === 'Alimentação')!;
    const market = food.subcategories.find((subcategory) => subcategory.name === 'Mercado')!.id;
    const cajuIncome = categories
      .find((category) => category.name === 'Benefícios')!
      .subcategories.find((subcategory) => subcategory.name === 'Caju')!.id;

    const create = (
      accountId: string,
      type: TransactionType,
      subcategoryId: string,
      amount: number,
    ) =>
      as('post', '/transactions').send({
        accountId,
        type,
        transactionDate: `${year}-03-10`,
        referenceMonth: month,
        amountCents: amount,
        description: `Teste ${suffix}`,
        items: [{ subcategoryId, amountCents: amount }],
      });
    await create(caju, TransactionType.INCOME, cajuIncome, 200_000);
    await create(caju, TransactionType.EXPENSE, market, 150_000);
    await create(checking, TransactionType.EXPENSE, market, 30_000);
  });

  afterAll(async () => {
    await app.close();
  });

  it('o painel separa renda de benefícios e mostra a composição da categoria', async () => {
    const dashboard = (await as('get', `/dashboard?referenceMonth=${month}`)).body
      .data as MonthDashboard;
    expect(dashboard.benefitIncomeCents).toBe(200_000);
    expect(dashboard.expenseCategories.find((item) => item.categoryId === food.id)).toMatchObject({
      totalCents: 180_000,
      benefitCents: 150_000,
    });
  });

  it('o orçamento pelo bolso tira o que passou pelo Caju', async () => {
    const total = (await as('get', `/budget/months/${month}`)).body.data as BudgetMonth;
    expect(total.categories.find((item) => item.categoryId === food.id)).toMatchObject({
      realizedCents: 180_000,
      benefitRealizedCents: 150_000,
    });

    const pocket = (await as('get', `/budget/months/${month}?scope=${BudgetScope.POCKET}`)).body
      .data as BudgetMonth;
    expect(pocket.scope).toBe(BudgetScope.POCKET);
    expect(pocket.categories.find((item) => item.categoryId === food.id)?.realizedCents).toBe(
      30_000,
    );
  });
});
