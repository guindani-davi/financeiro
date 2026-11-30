import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  DomainExceptionCode,
  type OpenShare,
  type Person,
  type RefundDetail,
  RefundLinkKind,
  type RefundPurchaseItem,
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

const link = (
  kind: RefundLinkKind,
  amountCents: number,
  target: Partial<Record<string, string>>,
) => ({
  kind,
  amountCents,
  splitShareId: null,
  transactionItemId: null,
  personId: null,
  incomeSubcategoryId: null,
  ...target,
});

describe('Reembolsos (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  const year = 2600 + Math.floor(Math.random() * 300);
  const month = `${year}-05-01`;
  const sub: Record<string, string> = {};
  let token: string;
  let accountId: string;
  let cardAccountId: string;
  let father: Person;

  const as = (method: 'get' | 'post' | 'put', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  const create = async (body: Record<string, unknown>): Promise<Transaction> => {
    const response = await as('post', '/transactions').send({
      transactionDate: `${year}-05-10`,
      referenceMonth: month,
      ...body,
    });
    expect(response.status).toBe(201);
    return response.body.data;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-refunds-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E reembolsos ${suffix}`, email, password: PASSWORD }, null);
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
    accountId = await account(AccountType.CHECKING, 'Conta');
    cardAccountId = await account(AccountType.CREDIT_CARD, 'Cartão');

    const categories: CategoryJson[] = (await as('get', '/categories')).body.data;
    for (const category of categories) {
      for (const subcategory of category.subcategories) {
        sub[`${category.name}/${subcategory.name}`] = subcategory.id;
      }
    }
    father = (
      await as('post', '/people').send({
        name: `Pai ${suffix}`,
        document: null,
        pixKey: null,
        notes: null,
      })
    ).body.data;
  });

  afterAll(async () => {
    await app.close();
  });

  it('o reembolso do pai quita a parte dele; o excedente vira crédito e receita', async () => {
    await create({
      accountId,
      type: TransactionType.EXPENSE,
      amountCents: 90_000,
      description: `Farmácia ${suffix}`,
      items: [
        {
          subcategoryId: sub['Pet Shop/Remédios'],
          amountCents: 90_000,
          shares: [{ personId: father.id, expectedAmountCents: 30_000 }],
        },
      ],
    });
    const refund = await create({
      accountId,
      type: TransactionType.REFUND,
      amountCents: 50_000,
      description: `Pix do pai ${suffix}`,
      items: [],
    });
    expect(refund.amountCents).toBe(50_000);

    const open: OpenShare[] = (await as('get', `/refunds/open-shares?personId=${father.id}`)).body
      .data;
    expect(open).toHaveLength(1);
    const share = link(RefundLinkKind.SHARE, 30_000, { splitShareId: open[0]!.splitShareId });
    const credit = link(RefundLinkKind.CREDIT, 15_000, { personId: father.id });
    const income = link(RefundLinkKind.INCOME, 5_000, {
      incomeSubcategoryId: sub['Outras receitas/Outros'],
    });

    const tooMuch = await as('put', `/refunds/${refund.id}/links`).send({
      links: [share, credit, { ...income, amountCents: 5_001 }],
      updatedAt: refund.updatedAt,
    });
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.error).toBe(DomainExceptionCode.REFUND_LINKS_INVALID);

    const saved = await as('put', `/refunds/${refund.id}/links`).send({
      links: [share, credit, income],
      updatedAt: refund.updatedAt,
    });
    expect(saved.status).toBe(200);
    const detail = saved.body.data as RefundDetail;
    expect(detail.links.map((item) => [item.kind, item.amountCents])).toEqual([
      [RefundLinkKind.SHARE, 30_000],
      [RefundLinkKind.CREDIT, 15_000],
      [RefundLinkKind.INCOME, 5_000],
    ]);
    expect(detail.links[0]!.label).toContain(`Farmácia ${suffix}`);
    expect(detail.links[1]!.label).toBe(`Crédito de ${father.name}`);
    expect((await as('get', `/refunds/open-shares?personId=${father.id}`)).body.data).toEqual([]);

    const stale = await as('put', `/refunds/${refund.id}/links`).send({
      links: [],
      updatedAt: refund.updatedAt,
    });
    expect(stale.status).toBe(409);
  });

  it('estorno no cartão abate o item da compra; o item vinculado não some na edição', async () => {
    const purchase = await create({
      accountId: cardAccountId,
      type: TransactionType.EXPENSE,
      amountCents: 20_000,
      description: `Loja ${suffix}`,
      items: [{ subcategoryId: sub['Alimentação/Mercado'], amountCents: 20_000 }],
    });
    const refund = await create({
      accountId: cardAccountId,
      type: TransactionType.REFUND,
      amountCents: 20_000,
      description: `Estorno loja ${suffix}`,
      items: [],
    });

    const candidates: RefundPurchaseItem[] = (
      await as('get', `/refunds/${refund.id}/purchase-items`)
    ).body.data;
    expect(candidates.map((item) => item.transactionItemId)).toContain(purchase.items[0]!.id);

    const saved = await as('put', `/refunds/${refund.id}/links`).send({
      links: [link(RefundLinkKind.ITEM, 20_000, { transactionItemId: purchase.items[0]!.id })],
      updatedAt: refund.updatedAt,
    });
    expect(saved.status).toBe(200);

    const edit = (items: unknown[]) =>
      as('put', `/transactions/${purchase.id}`).send({
        accountId: cardAccountId,
        type: TransactionType.EXPENSE,
        transactionDate: purchase.transactionDate,
        referenceMonth: purchase.referenceMonth,
        amountCents: 20_000,
        description: `Loja editada ${suffix}`,
        items,
        updatedAt: purchase.updatedAt,
      });

    // Sem o id do item, a edição o apagaria: recusada.
    const dropping = await edit([
      { subcategoryId: sub['Alimentação/Mercado'], amountCents: 20_000 },
    ]);
    expect(dropping.status).toBe(409);
    expect(dropping.body.error).toBe(DomainExceptionCode.REFUND_LINKED);

    const keeping = await edit([
      { id: purchase.items[0]!.id, subcategoryId: sub['Alimentação/Mercado'], amountCents: 20_000 },
    ]);
    expect(keeping.status).toBe(200);
    const links = ((await as('get', `/refunds/${refund.id}`)).body.data as RefundDetail).links;
    expect(links).toEqual([
      expect.objectContaining({ transactionItemId: purchase.items[0]!.id, amountCents: 20_000 }),
    ]);
  });
});
