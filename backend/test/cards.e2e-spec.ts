import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CardBillStatus,
  cardBillMonth,
  type CardSummary,
  type MonthDashboard,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  type Transaction,
  TransactionType,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IUsersService } from '../src/users/services/i.users.service.js';
import { monthStartFromToday, todayInSaoPaulo } from './dates.js';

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

describe('Cartões manuais (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  let token: string;
  let userId: string;
  let checking: string;
  let card: string;
  let market: string;

  const as = (method: 'get' | 'post' | 'patch', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  const purchase = (body: Record<string, unknown>) =>
    as('post', '/transactions').send({
      accountId: card,
      type: TransactionType.EXPENSE,
      description: `Compra ${suffix}`,
      ...body,
      items: [{ subcategoryId: market, amountCents: body['amountCents'] }],
    });

  const summary = async (): Promise<CardSummary> =>
    (await as('get', `/accounts/${card}/card-summary`)).body.data;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-cards-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E cartões ${suffix}`, email, password: PASSWORD }, null);
    userId = user.id;
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;

    const account = async (type: AccountType, extra: Record<string, unknown> = {}) =>
      as('post', '/accounts').send({
        ownerId: userId,
        institutionId: NUBANK,
        type,
        nickname: `${type} ${suffix}`,
        openingBalanceCents: 0,
        openingBalanceDate: '2026-01-01',
        ...extra,
      });
    checking = (await account(AccountType.CHECKING)).body.data.id;

    const halfDays = await account(AccountType.CREDIT_CARD, { closingDay: 3 });
    expect(halfDays.status).toBe(400);
    const created = await account(AccountType.CREDIT_CARD, { closingDay: 3, dueDay: 10 });
    expect(created.body.data).toMatchObject({ closingDay: 3, dueDay: 10 });
    card = created.body.data.id;

    const categories: CategoryJson[] = (await as('get', '/categories')).body.data;
    market = categories
      .find((category) => category.name === 'Alimentação')!
      .subcategories.find((subcategory) => subcategory.name === 'Mercado')!.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('parcelado em 3 vezes cria as parcelas, uma por fatura, com o resto na primeira', async () => {
    const created = await purchase({
      transactionDate: '2026-08-20',
      referenceMonth: '2026-09-01',
      amountCents: 30_001,
      installmentCount: 3,
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      amountCents: -10_001,
      installmentNumber: 1,
      installmentCount: 3,
    });

    const listed: Transaction[] = (await as('get', `/transactions?accountId=${card}&limit=50`)).body
      .data.items;
    expect(
      listed.map((item) => [item.referenceMonth, item.amountCents, item.installmentNumber]).sort(),
    ).toEqual([
      ['2026-09-01', -10_001, 1],
      ['2026-10-01', -10_000, 2],
      ['2026-11-01', -10_000, 3],
    ]);
  });

  it('só despesa de cartão pode ser parcelada', async () => {
    const response = await as('post', '/transactions').send({
      accountId: checking,
      type: TransactionType.EXPENSE,
      transactionDate: '2026-08-20',
      referenceMonth: '2026-08-01',
      amountCents: 10_000,
      description: `Conta ${suffix}`,
      items: [{ subcategoryId: market, amountCents: 10_000 }],
      installmentCount: 2,
    });
    expect(response.status).toBe(400);
  });

  it('a fatura é calculada e os pagamentos quitam as mais antigas primeiro', async () => {
    await purchase({
      transactionDate: '2026-10-25',
      referenceMonth: '2026-11-01',
      amountCents: 5_000,
    });
    const paid = await as('post', '/transfers').send({
      fromAccountId: checking,
      toAccountId: card,
      amountCents: 15_000,
      transactionDate: '2026-10-05',
      referenceMonth: '2026-10-01',
      description: `Pagamento ${suffix}`,
    });
    expect(paid.status).toBe(201);

    const data = await summary();
    const past = data.bills.filter((bill) => bill.referenceMonth <= '2026-11-01');
    expect(past.map((bill) => [bill.referenceMonth, bill.totalCents, bill.paidCents])).toEqual([
      ['2026-11-01', 15_000, 0],
      ['2026-10-01', 10_000, 4_999],
      ['2026-09-01', 10_001, 10_001],
    ]);
    expect(past.map((bill) => bill.status)).toEqual([
      CardBillStatus.UNPAID,
      CardBillStatus.PARTIALLY_PAID,
      CardBillStatus.PAID,
    ]);
    expect(past[2]).toMatchObject({ closingDate: '2026-09-03', dueDate: '2026-09-10' });
    expect(data.closedOpenCents).toBe(15_000 + 5_001);
  });

  it('parcelamento futuro aparece como comprometido', async () => {
    await purchase({
      transactionDate: '2099-01-20',
      referenceMonth: '2099-02-01',
      amountCents: 40_000,
      installmentCount: 4,
    });
    const data = await summary();
    expect(data.installments).toEqual([
      expect.objectContaining({ installmentCount: 4, totalCents: 40_000, remainingCount: 4 }),
    ]);
    expect(data.committedFutureCents).toBe(40_000);
  });

  it('editar uma parcela muda os itens das outras da mesma compra, na proporção', async () => {
    const categories: CategoryJson[] = (await as('get', '/categories')).body.data;
    const delivery = categories
      .find((category) => category.name === 'Alimentação')!
      .subcategories.find((subcategory) => subcategory.name === 'Delivery')!.id;
    const listed: Transaction[] = (await as('get', `/transactions?accountId=${card}&limit=50`)).body
      .data.items;
    const parcels = listed.filter(
      (item) => item.installmentCount === 3 && item.transactionDate < '2027-01-01',
    );
    const second = parcels.find((item) => item.installmentNumber === 2)!;
    const edited = await request(app.getHttpServer())
      .put(`/api/transactions/${second.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        accountId: card,
        type: TransactionType.EXPENSE,
        transactionDate: second.transactionDate,
        referenceMonth: second.referenceMonth,
        amountCents: 10_000,
        description: second.description,
        items: [{ id: second.items[0]!.id, subcategoryId: delivery, amountCents: 10_000 }],
        updatedAt: second.updatedAt,
      });
    expect(edited.status).toBe(200);

    const after: Transaction[] = (await as('get', `/transactions?accountId=${card}&limit=50`)).body
      .data.items;
    const first = after.find(
      (item) => item.id === parcels.find((p) => p.installmentNumber === 1)!.id,
    )!;
    expect(first.items).toEqual([
      expect.objectContaining({ subcategoryId: delivery, amountCents: 10_001 }),
    ]);
  });

  it('o Início mostra o cartão com o mesmo em aberto e a fatura atual (UC-60)', async () => {
    const data = await summary();
    const month = monthStartFromToday(0);
    const dashboard: MonthDashboard = (await as('get', `/dashboard?referenceMonth=${month}`)).body
      .data;
    const card = dashboard.cards.find((item) => item.accountId === data.accountId)!;
    expect(card).toMatchObject({ hasDays: true, closedOpenCents: data.closedOpenCents });
    // A fatura atual é a do ciclo de hoje, não a de uma parcela futura (2099).
    const cycle = cardBillMonth(todayInSaoPaulo(), 3, 10);
    const current = data.bills.find((bill) => bill.referenceMonth === cycle);
    expect(card.openBill?.referenceMonth).toBe(current?.referenceMonth);
    expect(card.openBill?.referenceMonth.startsWith('2099')).not.toBe(true);
  });
});
