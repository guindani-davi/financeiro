import { randomUUID } from 'node:crypto';
import {
  AccountType,
  type BudgetCategoryMonth,
  BudgetMode,
  type BudgetMonth,
  BudgetSource,
  CategoryKind,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  CommitmentAmountType,
  DomainExceptionCode,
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

/**
 * Orçamento num mês distante (o banco local é compartilhado com os outros testes): as somas de
 * realizado e a pagar são conferidas pela diferença, antes e depois.
 */
describe('Orçamento e previsto × realizado (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  // Um mês "só deste teste": 2040 + algo aleatório para não colidir entre execuções.
  const month = `${2040 + Math.floor(Math.random() * 50)}-${String(1 + Math.floor(Math.random() * 12)).padStart(2, '0')}-01`;
  const users: Record<'ana' | 'bia', { id: string; token: string }> = {
    ana: { id: '', token: '' },
    bia: { id: '', token: '' },
  };
  const category: Record<string, string> = {};
  const sub: Record<string, string> = {};
  let accountId: string;

  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'put' | 'delete', path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${users[who].token}`);

  const budget = async (who: 'ana' | 'bia'): Promise<BudgetMonth> => {
    const response = await as(who, 'get', `/budget/months/${month}`);
    expect(response.status).toBe(200);
    return response.body.data;
  };
  const line = (data: BudgetMonth, name: string): BudgetCategoryMonth =>
    data.categories.find((item) => item.categoryId === category[name])!;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-budget-${who}-${randomUUID()}@example.com`;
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

  it('linha por vigência, realizado, a pagar e saldo', async () => {
    // O mês sorteado pode ter sobrado de outra execução: começa do modo normal, sem ajuste.
    await as('ana', 'put', `/budget/months/${month}/mode`).send({ mode: BudgetMode.NORMAL });
    await as('ana', 'delete', `/budget/months/${month}/overrides/${category['Alimentação']}`);
    const before = await budget('ana');
    const foodBefore = line(before, 'Alimentação');

    const saved = await as('bia', 'post', '/budget/lines').send({
      categoryId: category['Alimentação'],
      validFrom: month,
      amountCents: 200_000,
      emergencyAmountCents: 120_000,
    });
    expect(saved.status).toBe(204);

    const income = await as('ana', 'post', '/budget/lines').send({
      categoryId: category['Salário'],
      validFrom: month,
      amountCents: 1,
      emergencyAmountCents: 1,
    });
    expect(income.status).toBe(422);
    expect(income.body.error).toBe(DomainExceptionCode.BUDGET_CATEGORY_INVALID);

    await as('ana', 'post', '/transactions').send({
      accountId,
      type: TransactionType.EXPENSE,
      transactionDate: month.replace(/01$/, '05'),
      referenceMonth: month,
      amountCents: 30_000,
      description: `Mercado ${suffix}`,
      items: [{ subcategoryId: sub['Alimentação/Mercado'], amountCents: 30_000 }],
    });
    await as('ana', 'post', '/commitments').send({
      name: `Feira ${suffix}`,
      kind: CategoryKind.EXPENSE,
      subcategoryId: sub['Alimentação/Mercado'],
      dueDay: 20,
      amountType: CommitmentAmountType.FIXED,
      payerId: null,
      defaultAccountId: null,
      paymentMethod: null,
      isEssential: false,
      reminderDaysBefore: 3,
      startMonth: month,
      amountCents: 10_000,
    });

    const after = line(await budget('bia'), 'Alimentação');
    expect(after).toMatchObject({ source: BudgetSource.LINE, budgetedCents: 200_000 });
    expect(after.realizedCents - foodBefore.realizedCents).toBe(30_000);
    expect(after.pendingCents - foodBefore.pendingCents).toBe(10_000);
    expect(after.balanceCents).toBe(200_000 - after.realizedCents - after.pendingCents);
  });

  it('modo Emergência e ajuste do mês', async () => {
    const normal = line(await budget('ana'), 'Alimentação');

    expect(
      (await as('bia', 'put', `/budget/months/${month}/mode`).send({ mode: BudgetMode.EMERGENCY }))
        .status,
    ).toBe(204);
    const emergency = await budget('ana');
    expect(emergency.mode).toBe(BudgetMode.EMERGENCY);
    const food = line(emergency, 'Alimentação');
    expect(food.budgetedCents).toBe(120_000);
    // A feira não é essencial: sai do a pagar e vai para "a cortar".
    // (O banco local guarda compromissos de execuções anteriores: compara pela diferença.)
    expect(normal.pendingCents - food.pendingCents).toBe(food.cutCents);
    expect(food.cutCents).toBeGreaterThanOrEqual(10_000);

    expect(
      (
        await as('ana', 'put', `/budget/months/${month}/overrides/${category['Alimentação']}`).send(
          {
            amountCents: 250_000,
            emergencyAmountCents: 150_000,
          },
        )
      ).status,
    ).toBe(204);
    expect(line(await budget('ana'), 'Alimentação')).toMatchObject({
      source: BudgetSource.OVERRIDE,
      budgetedCents: 150_000,
    });

    expect(
      (await as('ana', 'delete', `/budget/months/${month}/overrides/${category['Alimentação']}`))
        .status,
    ).toBe(204);
    expect(line(await budget('ana'), 'Alimentação').source).toBe(BudgetSource.LINE);
  });

  it('o Início traz o resumo do orçamento e as contas a vencer', async () => {
    const response = await as('ana', 'get', `/dashboard?referenceMonth=${month}`);
    expect(response.status).toBe(200);
    const dashboard = response.body.data as MonthDashboard;
    // O mês ficou em Emergência no teste anterior: vale o valor em emergência.
    expect(dashboard.budget.budgetedCents).toBeGreaterThanOrEqual(120_000);
    expect(Array.isArray(dashboard.upcomingBills)).toBe(true);
  });
});
