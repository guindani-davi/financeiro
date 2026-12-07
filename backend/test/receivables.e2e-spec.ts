import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  DomainExceptionCode,
  type MonthDashboard,
  type Person,
  type PersonReceivableDetail,
  RefundLinkKind,
  type ReceivablesSummary,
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

describe('A receber e baixas (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  const year = 2600 + Math.floor(Math.random() * 300);
  const month = `${year}-07-01`;
  const sub: Record<string, string> = {};
  let token: string;
  let accountId: string;
  let father: Person;
  let pharmacy: Transaction;

  const as = (method: 'get' | 'post' | 'put' | 'delete', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  const dashboard = async (referenceMonth: string): Promise<MonthDashboard> =>
    (await as('get', `/dashboard?referenceMonth=${referenceMonth}`)).body.data;

  const detail = async (): Promise<PersonReceivableDetail> =>
    (await as('get', `/receivables/${father.id}`)).body.data;

  const expense = async (description: string, day: string, amount: number, share: number) =>
    (
      await as('post', '/transactions').send({
        accountId,
        type: TransactionType.EXPENSE,
        transactionDate: `${year}-07-${day}`,
        referenceMonth: month,
        amountCents: amount,
        description: `${description} ${suffix}`,
        items: [
          {
            subcategoryId: sub['Alimentação/Mercado'],
            amountCents: amount,
            shares: [{ personId: father.id, expectedAmountCents: share }],
          },
        ],
      })
    ).body.data as Transaction;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-receivables-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E a receber ${suffix}`, email, password: PASSWORD }, null);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;

    accountId = (
      await as('post', '/accounts').send({
        ownerId: user.id,
        institutionId: NUBANK,
        type: AccountType.CHECKING,
        nickname: `Conta ${suffix}`,
        openingBalanceCents: 0,
        openingBalanceDate: '2026-08-01',
      })
    ).body.data.id;
    const categories: CategoryJson[] = (await as('get', '/categories')).body.data;
    for (const category of categories) {
      for (const subcategory of category.subcategories) {
        sub[`${category.name}/${subcategory.name}`] = subcategory.id;
      }
    }
    father = (
      await as('post', '/people').send({
        name: `Pai ${suffix}`,
        pixKey: null,
        notes: null,
      })
    ).body.data;

    pharmacy = await expense('Farmácia', '05', 90_000, 30_000);
    await expense('Consulta', '12', 40_000, 20_000);
  });

  afterAll(async () => {
    await app.close();
  });

  it('o reembolso quita uma parte e guarda o excedente como crédito', async () => {
    const refund = (
      await as('post', '/transactions').send({
        accountId,
        type: TransactionType.REFUND,
        transactionDate: `${year}-07-20`,
        referenceMonth: month,
        amountCents: 40_000,
        description: `Pix do pai ${suffix}`,
        items: [],
      })
    ).body.data as Transaction;
    const [first] = (await detail()).openShares;
    const saved = await as('put', `/refunds/${refund.id}/links`).send({
      links: [
        {
          kind: RefundLinkKind.SHARE,
          amountCents: 30_000,
          splitShareId: first!.splitShareId,
          transactionItemId: null,
          personId: null,
          incomeSubcategoryId: null,
        },
        {
          kind: RefundLinkKind.CREDIT,
          amountCents: 10_000,
          splitShareId: null,
          transactionItemId: null,
          personId: father.id,
          incomeSubcategoryId: null,
        },
      ],
      updatedAt: refund.updatedAt,
    });
    expect(saved.status).toBe(200);

    const summary = (await as('get', '/receivables')).body.data as ReceivablesSummary;
    expect(summary.people.find((item) => item.person.id === father.id)).toMatchObject({
      expectedAmountCents: 50_000,
      receivedAmountCents: 30_000,
      creditAmountCents: 10_000,
      openAmountCents: 10_000,
    });
    // No Início, o do mês é por parte: o crédito não abate nenhuma ainda.
    expect((await dashboard(month)).receivables.monthOpenCents).toBe(20_000);
  });

  it('aplicar o crédito quita a próxima parte', async () => {
    const applied = await as('post', `/receivables/${father.id}/apply-credit`);
    expect(applied.body.data).toEqual({ appliedCents: 10_000 });

    const after = await detail();
    expect(after.receivable).toMatchObject({ creditAmountCents: 0, openAmountCents: 10_000 });
    expect(after.openShares).toEqual([
      expect.objectContaining({ expectedAmountCents: 20_000, receivedAmountCents: 10_000 }),
    ]);
    expect(after.refunds.map((entry) => entry.amountCents).sort()).toEqual([10_000, 30_000]);

    // O que ficou em aberto em julho é o do mês em julho e vira atrasado em agosto.
    const july = await dashboard(month);
    const august = await dashboard(`${year}-08-01`);
    expect(july.receivables.monthOpenCents).toBe(10_000);
    expect(august.receivables.monthOpenCents).toBe(0);
    expect(august.receivables.overdueOpenCents - july.receivables.overdueOpenCents).toBe(10_000);
  });

  it('dar baixa no que falta vira despesa no mês dela; desfazer volta a parte', async () => {
    const [open] = (await detail()).openShares;
    const tooMuch = await as('post', '/receivables/write-offs').send({
      splitShareId: open!.splitShareId,
      amountCents: 10_001,
      subcategoryId: open!.subcategoryId,
      referenceMonth: `${year}-08-01`,
      reason: 'Esqueceu',
    });
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.error).toBe(DomainExceptionCode.REFUND_WRITE_OFF_INVALID);

    const written = await as('post', '/receivables/write-offs').send({
      splitShareId: open!.splitShareId,
      amountCents: 10_000,
      subcategoryId: open!.subcategoryId,
      referenceMonth: `${year}-08-01`,
      reason: 'Esqueceu',
    });
    expect(written.status).toBe(201);
    const afterWriteOff = written.body.data as PersonReceivableDetail;
    expect(afterWriteOff.receivable.openAmountCents).toBe(0);
    expect(afterWriteOff.openShares).toEqual([]);
    expect(afterWriteOff.writeOffs).toEqual([
      expect.objectContaining({ amountCents: 10_000, reason: 'Esqueceu' }),
    ]);

    const august = (await as('get', `/dashboard?referenceMonth=${year}-08-01`)).body
      .data as MonthDashboard;
    expect(august.expenseCents).toBe(10_000);
    expect((await dashboard(month)).receivables.monthOpenCents).toBe(0);

    const undone = await as(
      'delete',
      `/receivables/write-offs/${afterWriteOff.writeOffs[0]!.id}?updatedAt=${encodeURIComponent(afterWriteOff.writeOffs[0]!.updatedAt)}`,
    );
    expect(undone.status).toBe(204);
    expect((await detail()).receivable.openAmountCents).toBe(10_000);
  });

  it('a parte que recebeu reembolso não some na edição', async () => {
    const current = (await as('get', `/transactions/${pharmacy.id}`)).body.data as Transaction;
    const dropping = await as('put', `/transactions/${pharmacy.id}`).send({
      accountId,
      type: TransactionType.EXPENSE,
      transactionDate: current.transactionDate,
      referenceMonth: current.referenceMonth,
      amountCents: 90_000,
      description: current.description,
      items: [
        {
          id: current.items[0]!.id,
          subcategoryId: sub['Alimentação/Mercado'],
          amountCents: 90_000,
        },
      ],
      updatedAt: current.updatedAt,
    });
    expect(dropping.status).toBe(409);
    expect(dropping.body.error).toBe(DomainExceptionCode.REFUND_LINKED);
  });
});
