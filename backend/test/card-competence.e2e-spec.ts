import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CardCompetence,
  type CardSummary,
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

/** Fatura x competência no cartão, pela escolha do dono (UC-18). */
describe('Competência do cartão (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  let token: string;
  let card: string;
  let coupleCard: string;
  let market: string;

  const as = (method: 'get' | 'post' | 'put', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  const purchase = (accountId: string, body: Record<string, unknown>) =>
    as('post', '/transactions').send({
      accountId,
      type: TransactionType.EXPENSE,
      description: `Compra ${suffix}`,
      // A competência mandada é ignorada no cartão.
      referenceMonth: '2020-01-01',
      ...body,
      items: [{ subcategoryId: market, amountCents: body['amountCents'] }],
    });

  const months = async (id: string): Promise<[string | null, string]> => {
    const transaction: Transaction = (await as('get', `/transactions/${id}`)).body.data;
    return [transaction.billMonth, transaction.referenceMonth];
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-card-competence-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E competência ${suffix}`, email, password: PASSWORD }, null);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;

    const account = async (ownerId: string | null, closingDay: number, dueDay: number) =>
      (
        await as('post', '/accounts').send({
          ownerId,
          institutionId: NUBANK,
          type: AccountType.CREDIT_CARD,
          nickname: `Cartão ${closingDay}/${dueDay} ${suffix}`,
          openingBalanceCents: 0,
          openingBalanceDate: '2026-01-01',
          closingDay,
          dueDay,
        })
      ).body.data.id as string;
    card = await account(user.id, 1, 8);
    coupleCard = await account(null, 29, 5);

    const categories: CategoryJson[] = (await as('get', '/categories')).body.data;
    market = categories
      .find((category) => category.name === 'Alimentação')!
      .subcategories.find((subcategory) => subcategory.name === 'Mercado')!.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('padrão: a fatura sai da data e a compra conta no mês do vencimento', async () => {
    expect((await as('get', '/users/me/card-competence')).body.data).toEqual({
      mode: CardCompetence.DUE_MONTH,
    });
    // Fecha dia 1: a compra do próprio dia 1 já vai para a fatura seguinte.
    const created = await purchase(card, { transactionDate: '2026-11-01', amountCents: 1_000 });
    expect(created.status).toBe(201);
    expect(await months(created.body.data.id)).toEqual(['2026-12-01', '2026-12-01']);
  });

  it('no mês anterior ao vencimento: recalcula o que já existe e vale para o que vem', async () => {
    const before = await purchase(card, { transactionDate: '2026-11-15', amountCents: 2_000 });
    const couple = await purchase(coupleCard, {
      transactionDate: '2026-11-28',
      amountCents: 3_000,
    });

    const saved = await as('put', '/users/me/card-competence').send({
      mode: CardCompetence.MONTH_BEFORE_DUE,
    });
    expect(saved.body.data).toEqual({ mode: CardCompetence.MONTH_BEFORE_DUE });
    expect(await months(before.body.data.id)).toEqual(['2026-12-01', '2026-11-01']);
    // O cartão do casal conta sempre no mês do vencimento (fecha 29: a compra de 28/11 vence 05/12).
    expect(await months(couple.body.data.id)).toEqual(['2026-12-01', '2026-12-01']);

    // Parcelada: uma parcela por fatura, cada uma contando no mês anterior ao vencimento.
    const installments = await purchase(card, {
      transactionDate: '2026-12-02',
      amountCents: 4_000,
      installmentCount: 2,
    });
    expect(installments.status).toBe(201);
    const listed: Transaction[] = (
      await as('get', `/transactions?accountId=${card}&search=${suffix}&limit=50`)
    ).body.data.items;
    expect(
      listed
        .filter((item) => item.installmentCount === 2)
        .map((item) => [item.billMonth, item.referenceMonth, item.installmentNumber])
        .sort(),
    ).toEqual([
      ['2027-01-01', '2026-12-01', 1],
      ['2027-02-01', '2027-01-01', 2],
    ]);

    // A fatura escolhida à mão vale; a competência sai dela.
    const chosen = await purchase(card, {
      transactionDate: '2026-12-05',
      billMonth: '2026-12-01',
      amountCents: 5_000,
    });
    expect(await months(chosen.body.data.id)).toEqual(['2026-12-01', '2026-11-01']);

    // As faturas seguem pelo mês do vencimento.
    const summary: CardSummary = (await as('get', `/accounts/${card}/card-summary`)).body.data;
    expect(summary.bills.find((bill) => bill.referenceMonth === '2026-12-01')).toMatchObject({
      totalCents: 8_000,
      dueDate: '2026-12-08',
    });
  });

  it('recusa uma escolha que não existe', async () => {
    const response = await as('put', '/users/me/card-competence').send({ mode: 'whenever' });
    expect(response.status).toBe(400);
  });
});
