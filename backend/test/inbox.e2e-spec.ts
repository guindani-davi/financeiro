import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CategoryKind,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  DomainExceptionCode,
  type MonthDashboard,
  ReviewStatus,
  TransactionType,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IPluggyClient } from '../src/pluggy/i.pluggy.client.js';
import {
  FAKE_PLUGGY_SECRET,
  FakePluggyClient,
  pluggyTransaction,
} from '../src/testing/fake-pluggy.client.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

const PASSWORD = 'senha-de-teste-bem-longa';
const NUBANK = '019ab000-0000-7000-8000-000000000001';
const MONTH = '2026-11-01';

interface TransactionJson {
  id: string;
  description: string;
  type: TransactionType;
  amountCents: number;
  transactionDate: string;
  reviewStatus: ReviewStatus;
  items: { subcategoryId: string; amountCents: number }[];
  updatedAt: string;
}

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

describe('Caixa de entrada (e2e, Pluggy falso)', () => {
  let app: NestExpressApplication;
  const pluggy = new FakePluggyClient();
  const suffix = randomUUID().slice(0, 8);
  const itemId = `item-${randomUUID()}`;
  const bank = `${itemId}-bank`;
  const users: Record<'ana' | 'bia', { id: string; token: string; name: string }> = {
    ana: { id: '', token: '', name: '' },
    bia: { id: '', token: '', name: '' },
  };
  let checkingId: string;
  let expenseSub: string;
  let incomeSub: string;

  const api = () => request(app.getHttpServer());
  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'put' | 'delete', path: string) =>
    api()[method](`/api${path}`).set('Authorization', `Bearer ${users[who].token}`);
  const inbox = async (who: 'ana' | 'bia'): Promise<TransactionJson[]> =>
    (await as(who, 'get', `/transactions?accountId=${checkingId}&reviewStatus=pending`)).body.data
      .items;
  const byDescription = async (description: string): Promise<TransactionJson> =>
    (await as('ana', 'get', `/transactions?accountId=${checkingId}`)).body.data.items.find(
      (item: TransactionJson) => item.description === description,
    );
  const dashboard = async (who: 'ana' | 'bia'): Promise<MonthDashboard> =>
    (await as(who, 'get', `/dashboard?referenceMonth=${MONTH}`)).body.data;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IPluggyClient)
      .useValue(pluggy)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-inbox-${who}-${randomUUID()}@example.com`;
      const name = `E2E ${who} ${suffix}`;
      const user = await app.get(IUsersService).create({ name, email, password: PASSWORD }, null);
      const login = await api()
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      users[who] = { id: user.id, token: login.body.data.accessToken, name };
    }

    const categories: {
      kind: CategoryKind;
      subcategories: { id: string; isPrivate: boolean; archivedAt: string | null }[];
    }[] = (await as('ana', 'get', '/categories')).body.data;
    const firstOf = (kind: CategoryKind) =>
      categories
        .filter((category) => category.kind === kind)
        .flatMap((category) => category.subcategories)
        .find((sub) => !sub.isPrivate && sub.archivedAt === null)!.id;
    expenseSub = firstOf(CategoryKind.EXPENSE);
    incomeSub = firstOf(CategoryKind.INCOME);

    await as('ana', 'put', '/open-finance/credentials').send({
      clientId: `client-${suffix}`,
      clientSecret: FAKE_PLUGGY_SECRET,
    });
    const connection = await as('ana', 'post', '/open-finance/connections').send({
      externalItemId: itemId,
      institutionId: NUBANK,
    });
    checkingId = (
      await as('ana', 'post', '/accounts').send({
        ownerId: users.ana.id,
        institutionId: NUBANK,
        type: AccountType.CHECKING,
        nickname: `Conta ${suffix}`,
        openingBalanceCents: 0,
        openingBalanceDate: '2026-10-31',
      })
    ).body.data.id;
    await as('ana', 'put', `/open-finance/connections/${connection.body.data.id}/links`).send({
      links: [{ externalId: bank, accountId: checkingId }],
    });
    pluggy.transactions.set(bank, [
      pluggyTransaction({
        id: `${bank}-1`,
        date: '2026-11-05T15:00:00Z',
        amount: -50,
        description: 'MERCADO',
      }),
      pluggyTransaction({
        id: `${bank}-2`,
        date: '2026-11-06T15:00:00Z',
        amount: 200,
        description: 'PIX RECEBIDO',
        operationType: 'PIX',
      }),
      pluggyTransaction({
        id: `${bank}-3`,
        date: '2026-11-07T15:00:00Z',
        amount: -500,
        description: 'PAGAMENTO FATURA',
        operationType: 'PAGAMENTO_FATURA',
      }),
    ]);
    const sync = await as(
      'ana',
      'post',
      `/open-finance/connections/${connection.body.data.id}/sync`,
    );
    expect(sync.body.data.inserted).toBe(3);
  });

  afterAll(async () => {
    await app.close();
  });

  it('a caixa de entrada lista as importadas não revisadas, só para a dona', async () => {
    const mine = await inbox('ana');
    expect(mine.map((item) => item.description).sort()).toEqual([
      'MERCADO',
      'PAGAMENTO FATURA',
      'PIX RECEBIDO',
    ]);
    expect(await inbox('bia')).toEqual([]);
  });

  it('o painel mostra "A classificar" e a quantidade a revisar', async () => {
    const ana = await dashboard('ana');
    expect(ana.reviewPendingCount).toBe(3);
    expect(ana.expenseCategories).toContainEqual(
      expect.objectContaining({ name: 'A classificar', totalCents: 5_000, isUnclassified: true }),
    );
    expect(ana.incomeCategories).toContainEqual(
      expect.objectContaining({ name: 'A classificar', totalCents: 20_000, isUnclassified: true }),
    );

    const bia = await dashboard('bia');
    expect(bia.reviewPendingCount).toBe(0);
    expect(bia.expenseCategories).toContainEqual(
      expect.objectContaining({
        name: `A classificar — ${users.ana.name}`,
        totalCents: 5_000,
        subcategories: [],
      }),
    );
  });

  it('importada não é editada pela rota comum nem excluída', async () => {
    const market = await byDescription('MERCADO');
    const put = await as('ana', 'put', `/transactions/${market.id}`).send({
      accountId: checkingId,
      type: TransactionType.EXPENSE,
      transactionDate: market.transactionDate,
      referenceMonth: MONTH,
      amountCents: 4_000,
      description: 'Mercado',
      items: [{ subcategoryId: expenseSub, amountCents: 4_000 }],
      updatedAt: market.updatedAt,
    });
    expect(put.status).toBe(422);
    expect(put.body.error).toBe(DomainExceptionCode.IMPORTED_TRANSACTION_LOCKED);

    const del = await as(
      'ana',
      'delete',
      `/transactions/${market.id}?updatedAt=${encodeURIComponent(market.updatedAt)}`,
    );
    expect(del.status).toBe(422);
  });

  it('revisa uma despesa: itens somando o valor do banco, que não muda', async () => {
    const market = await byDescription('MERCADO');
    const review = (body: object) =>
      as('ana', 'post', `/transactions/${market.id}/review`).send({
        type: TransactionType.EXPENSE,
        referenceMonth: MONTH,
        description: 'Mercado do mês',
        updatedAt: market.updatedAt,
        ...body,
      });

    const wrongSum = await review({ items: [{ subcategoryId: expenseSub, amountCents: 4_000 }] });
    expect(wrongSum.body.error).toBe(DomainExceptionCode.TRANSACTION_ITEMS_SUM_MISMATCH);

    const wrongSign = await review({
      type: TransactionType.INCOME,
      items: [{ subcategoryId: incomeSub, amountCents: 5_000 }],
    });
    expect(wrongSign.body.error).toBe(DomainExceptionCode.VALIDATION_FAILED);

    const ok = await review({ items: [{ subcategoryId: expenseSub, amountCents: 5_000 }] });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({
      description: 'Mercado do mês',
      amountCents: -5_000,
      reviewStatus: ReviewStatus.REVIEWED,
      items: [{ subcategoryId: expenseSub, amountCents: 5_000 }],
    });

    // Revisada, a Bia passa a ver.
    const forBia = await as('bia', 'get', `/transactions/${market.id}`);
    expect(forBia.status).toBe(200);
  });

  it('confirma o pagamento de fatura sem itens', async () => {
    const bill = await byDescription('PAGAMENTO FATURA');
    expect(bill.type).toBe(TransactionType.CARD_BILL_PAYMENT);
    const withItems = await as('ana', 'post', `/transactions/${bill.id}/review`).send({
      type: TransactionType.CARD_BILL_PAYMENT,
      referenceMonth: MONTH,
      description: bill.description,
      items: [{ subcategoryId: expenseSub, amountCents: 50_000 }],
      updatedAt: bill.updatedAt,
    });
    expect(withItems.body.error).toBe(DomainExceptionCode.TRANSACTION_ITEMS_NOT_ALLOWED);

    const batch = await as('ana', 'post', '/transactions/review-batch').send({
      transactions: [{ id: bill.id, updatedAt: bill.updatedAt }],
      subcategoryId: null,
    });
    expect(batch.status).toBe(200);
    expect(batch.body.data).toEqual({ reviewed: 1 });
  });

  it('em lote: a mesma subcategoria; recusa misturar tipos e não grava nada', async () => {
    const pix = await byDescription('PIX RECEBIDO');
    const market = await byDescription('Mercado do mês');

    const mixed = await as('ana', 'post', '/transactions/review-batch').send({
      transactions: [
        { id: pix.id, updatedAt: pix.updatedAt },
        { id: market.id, updatedAt: market.updatedAt },
      ],
      subcategoryId: incomeSub,
    });
    expect(mixed.status).toBe(422);
    expect((await byDescription('PIX RECEBIDO')).reviewStatus).toBe(ReviewStatus.PENDING);

    const byBia = await as('bia', 'post', '/transactions/review-batch').send({
      transactions: [{ id: pix.id, updatedAt: pix.updatedAt }],
      subcategoryId: incomeSub,
    });
    expect(byBia.status).toBe(404);

    const ok = await as('ana', 'post', '/transactions/review-batch').send({
      transactions: [{ id: pix.id, updatedAt: pix.updatedAt }],
      subcategoryId: incomeSub,
    });
    expect(ok.body.data).toEqual({ reviewed: 1 });
    expect(await byDescription('PIX RECEBIDO')).toMatchObject({
      reviewStatus: ReviewStatus.REVIEWED,
      items: [{ subcategoryId: incomeSub, amountCents: 20_000 }],
    });

    expect(await inbox('ana')).toEqual([]);
    const ana = await dashboard('ana');
    expect(ana.reviewPendingCount).toBe(0);
    expect(ana.expenseCategories.some((row) => row.name === 'A classificar')).toBe(false);
  });
});
