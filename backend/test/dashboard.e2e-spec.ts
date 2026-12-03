import { randomUUID } from 'node:crypto';
import {
  AccountType,
  type CategoryTotal,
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
const ITAU = '019ab000-0000-7000-8000-000000000002';

type Who = 'ana' | 'bia';

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

/** Um mês distante e aleatório: o painel soma tudo da competência, de todos os testes. */
function randomFutureMonth(): string {
  const year = 2100 + Math.floor(Math.random() * 800);
  const month = String(1 + Math.floor(Math.random() * 12)).padStart(2, '0');
  return `${year}-${month}-01`;
}

describe('Painel do mês (e2e, Supabase local)', () => {
  let app: NestExpressApplication;
  const tokens: Record<Who, string> = { ana: '', bia: '' };
  const names: Record<Who, string> = { ana: '', bia: '' };
  const month = randomFutureMonth();
  const suffix = randomUUID().slice(0, 6);

  const as = (who: Who, method: 'get' | 'post', path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${tokens[who]}`);

  async function dashboard(who: Who): Promise<MonthDashboard> {
    const response = await as(who, 'get', `/dashboard?referenceMonth=${month}`);
    expect(response.status).toBe(200);
    return response.body.data;
  }

  const find = (list: CategoryTotal[], name: string) => list.find((item) => item.name === name);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const sub: Record<string, string> = {};
    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-${who}-${randomUUID()}@example.com`;
      names[who] = `${who} ${suffix}`;
      const user = await app
        .get(IUsersService)
        .create({ name: names[who], email, password: PASSWORD }, null);
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      tokens[who] = login.body.data.accessToken;

      if (Object.keys(sub).length === 0) {
        const categories: { name: string; subcategories: { id: string; name: string }[] }[] = (
          await as(who, 'get', '/categories')
        ).body.data;
        for (const category of categories) {
          for (const subcategory of category.subcategories) {
            sub[`${category.name}/${subcategory.name}`] = subcategory.id;
          }
        }
      }

      const account = await as(who, 'post', '/accounts').send({
        ownerId: user.id,
        institutionId: ITAU,
        type: AccountType.CHECKING,
        nickname: `Conta painel ${who} ${suffix}`,
        openingBalanceCents: 0,
        openingBalanceDate: '2026-01-01',
      });
      const post = (type: TransactionType, items: [string, number][]) =>
        as(who, 'post', '/transactions').send({
          accountId: account.body.data.id,
          type,
          transactionDate: month,
          referenceMonth: month,
          amountCents: items.reduce((sum, [, cents]) => sum + cents, 0),
          description: 'Teste painel',
          items: items.map(([subcategoryId, amountCents]) => ({ subcategoryId, amountCents })),
        });

      await post(TransactionType.EXPENSE, [
        [sub['Alimentação/Mercado']!, who === 'ana' ? 30_000 : 20_000],
        [sub['Mesada/Mesada básica']!, who === 'ana' ? 5_000 : 7_000],
      ]);
      await post(TransactionType.INCOME, [[sub['Salário/Salário Davi']!, 100_000]]);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('cada conta do saldo vem com o tipo', async () => {
    const data = await dashboard('bia');
    const own = data.accounts.find((account) => account.nickname.startsWith('Conta painel bia'));
    expect(own?.type).toBe(AccountType.CHECKING);
  });

  it('totais do mês incluem a mesada dos dois', async () => {
    const data = await dashboard('bia');
    expect(data).toMatchObject({
      referenceMonth: month,
      incomeCents: 200_000,
      expenseCents: 62_000,
      balanceCents: 138_000,
    });
  });

  it('para a Bia, a mesada da Ana é uma linha só; a dela vem com o detalhe', async () => {
    const data = await dashboard('bia');
    expect(find(data.expenseCategories, `Mesada — ${names.ana}`)).toMatchObject({
      totalCents: 5_000,
      subcategories: [],
      isPrivateSummary: true,
    });
    expect(find(data.expenseCategories, 'Mesada')?.subcategories).toEqual([
      expect.objectContaining({ name: 'Mesada básica', totalCents: 7_000 }),
    ]);
    expect(find(data.expenseCategories, 'Alimentação')?.totalCents).toBe(50_000);
  });

  it('as linhas somam o total, para os dois', async () => {
    for (const who of ['ana', 'bia'] as const) {
      const data = await dashboard(who);
      expect(data.expenseCategories.reduce((sum, item) => sum + item.totalCents, 0)).toBe(
        data.expenseCents,
      );
    }
  });

  it('valida a competência', async () => {
    const response = await as('ana', 'get', '/dashboard?referenceMonth=2026-11-15');
    expect(response.status).toBe(400);
  });
});
