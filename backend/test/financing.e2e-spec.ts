import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  FinancingPrepaymentMode,
  type FinancingSummary,
  type Transfer,
  TransactionType,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

const PASSWORD = 'senha-de-teste-bem-longa';
const CAIXA = '019ab000-0000-7000-8000-000000000001';

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

interface CategoryJson {
  name: string;
  subcategories: { id: string; name: string }[];
}

describe('Financiamento (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  let token: string;
  let checking: string;
  let financing: string;
  let housing: string;

  const as = (method: 'get' | 'post' | 'put' | 'delete', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  const summary = async (): Promise<FinancingSummary> =>
    (await as('get', `/financing/${financing}`)).body.data;

  const installment = (number: number, dueDate: string, extra: Record<string, unknown> = {}) => ({
    number,
    dueDate,
    totalCents: 270_000,
    amortizationCents: 60_000,
    interestCents: 200_000,
    insuranceCents: 8_000,
    feesCents: 2_000,
    paidOn: null,
    transactionId: null,
    ...extra,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-financing-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E financiamento ${suffix}`, email, password: PASSWORD }, null);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;

    const account = async (type: AccountType, ownerId: string | null) =>
      (
        await as('post', '/accounts').send({
          ownerId,
          institutionId: CAIXA,
          type,
          nickname: `${type} ${suffix}`,
          openingBalanceCents: 0,
          openingBalanceDate: '2026-01-01',
        })
      ).body.data.id as string;
    checking = await account(AccountType.CHECKING, null);
    financing = await account(AccountType.FINANCING, null);
    void user;

    const categories: CategoryJson[] = (await as('get', '/categories')).body.data;
    housing = categories
      .flatMap((category) => category.subcategories)
      .find((subcategory) => subcategory.name === 'Parcela do apartamento')!.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('sem contrato, a tela pede o cadastro; com ele, saldo e projeção SAC', async () => {
    expect((await summary()).contract).toBeNull();

    const saved = await as('put', `/financing/${financing}/contract`).send({
      principalCents: 30_000_000,
      contractDate: '2025-01-15',
      annualRateBp: 950,
      termMonths: 360,
      initialBalanceCents: 21_000_000,
      firstInstallmentNumber: 13,
      firstDueDate: '2026-02-10',
    });
    expect(saved.status).toBe(200);
    const data: FinancingSummary = saved.body.data;
    expect(data.balanceCents).toBe(21_000_000);
    expect(data.remainingInstallments).toBe(348);
    expect(data.projection[0]).toMatchObject({ number: 13, dueDate: '2026-02-10' });
    expect(data.projection).toHaveLength(12);
  });

  it('parcela paga ligada à despesa reduz o saldo devedor (G33)', async () => {
    const expense = await as('post', '/transactions').send({
      accountId: checking,
      type: TransactionType.EXPENSE,
      transactionDate: '2026-02-09',
      referenceMonth: '2026-02-01',
      amountCents: 270_000,
      description: `Parcela ${suffix}`,
      items: [{ subcategoryId: housing, amountCents: 270_000 }],
    });
    expect(expense.status).toBe(201);

    const candidates = (
      await as('get', `/financing/${financing}/payment-candidates`).query({
        dueDate: '2026-02-10',
        totalCents: 270_000,
      })
    ).body.data;
    expect(candidates).toContainEqual(
      expect.objectContaining({ transactionId: expense.body.data.id, amountCents: 270_000 }),
    );

    const wrongParts = await as('post', `/financing/${financing}/installments`).send(
      installment(13, '2026-02-10', { feesCents: 1 }),
    );
    expect(wrongParts.status).toBe(400);

    const saved = await as('post', `/financing/${financing}/installments`).send(
      installment(13, '2026-02-10', { paidOn: '2026-02-09', transactionId: expense.body.data.id }),
    );
    expect(saved.status).toBe(201);
    const data: FinancingSummary = saved.body.data;
    expect(data).toMatchObject({
      balanceCents: 21_000_000 - 60_000,
      amortizedCents: 60_000,
      interestPaidCents: 200_000,
      insuranceAndFeesPaidCents: 10_000,
    });
    expect(data.projection[0]).toMatchObject({
      number: 14,
      dueDate: '2026-03-10',
      // Saldo ÷ restantes (20.940.000 ÷ 347) passa a amortização do boleto (60.000).
      amortizationCents: Math.ceil(20_940_000 / 347),
      insuranceCents: 8_000,
      feesCents: 2_000,
    });

    const accounts = (await as('get', '/accounts')).body.data as {
      id: string;
      balanceCents: number;
    }[];
    expect(accounts.find((account) => account.id === financing)!.balanceCents).toBe(
      -(21_000_000 - 60_000),
    );
  });

  it('amortização extra sai da conta corrente e mostra a diferença para o informado', async () => {
    const saved = await as('post', `/financing/${financing}/prepayments`).send({
      prepaidOn: '2026-02-20',
      amountCents: 1_000_000,
      mode: FinancingPrepaymentMode.REDUCE_TERM,
      reportedBalanceCents: 19_939_000,
      counterpartAccountId: checking,
    });
    expect(saved.status).toBe(201);
    const data: FinancingSummary = saved.body.data;
    expect(data.balanceCents).toBe(21_000_000 - 60_000 - 1_000_000);
    expect(data.prepayments[0]).toMatchObject({
      computedBalanceCents: 19_940_000,
      reportedBalanceCents: 19_939_000,
      counterpartAccountId: checking,
    });

    const accounts = (await as('get', '/accounts')).body.data as {
      id: string;
      balanceCents: number;
    }[];
    expect(accounts.find((account) => account.id === checking)!.balanceCents).toBe(
      -270_000 - 1_000_000,
    );
  });

  it('a transferência da amortização só sai pela tela do financiamento', async () => {
    const transferId = (
      await as('get', `/transactions?accountId=${checking}&referenceMonth=2026-02-01&limit=50`)
    ).body.data.items.find((item: { type: string }) => item.type === TransactionType.TRANSFER)
      .transferId as string;
    const transfer: Transfer = (await as('get', `/transfers/${transferId}`)).body.data;
    const blocked = await as('delete', `/transfers/${transferId}`).query({
      updatedAt: transfer.updatedAt,
    });
    expect(blocked.status).toBe(400);

    const direct = await as('post', '/transfers').send({
      fromAccountId: checking,
      toAccountId: financing,
      amountCents: 1_000,
      transactionDate: '2026-02-21',
      referenceMonth: '2026-02-01',
      description: `Direta ${suffix}`,
    });
    expect(direct.status).toBe(400);

    const prepayment = (await summary()).prepayments[0]!;
    const removed = await as('delete', `/financing/${financing}/prepayments/${prepayment.id}`);
    expect(removed.status).toBe(200);
    expect(removed.body.data.balanceCents).toBe(21_000_000 - 60_000);
  });
});
