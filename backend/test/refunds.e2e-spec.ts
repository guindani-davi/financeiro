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
  type RefundSuggestion,
  RefundSuggestionKind,
  type Transaction,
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

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

interface CategoryJson {
  name: string;
  subcategories: { id: string; name: string }[];
}

describe('Reembolsos (e2e)', () => {
  let app: NestExpressApplication;
  const pluggy = new FakePluggyClient();
  const suffix = randomUUID().slice(0, 8);
  const itemId = `item-${randomUUID()}`;
  const bank = `${itemId}-bank`;
  const card = `${itemId}-card`;
  const today = new Date().toISOString().slice(0, 10);
  const year = 2600 + Math.floor(Math.random() * 300);
  const month = `${year}-05-01`;
  const sub: Record<string, string> = {};
  let token: string;
  let accountId: string;
  let cardAccountId: string;
  let father: Person;
  let pix: Transaction;
  let purchase: Transaction;
  let cardRefund: Transaction;

  const as = (method: 'get' | 'post' | 'put', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  const imported = async (account: string, externalId: string): Promise<Transaction> => {
    const items: Transaction[] = (await as('get', `/transactions?accountId=${account}&limit=50`))
      .body.data.items;
    return items.find((item) => item.description.startsWith(externalId))!;
  };

  const suggestions = async (): Promise<RefundSuggestion[]> =>
    (await as('get', '/refunds/suggestions')).body.data;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IPluggyClient)
      .useValue(pluggy)
      .compile();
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

    const account = (type: AccountType, nickname: string) =>
      as('post', '/accounts').send({
        ownerId: user.id,
        institutionId: NUBANK,
        type,
        nickname: `${nickname} ${suffix}`,
        openingBalanceCents: 0,
        openingBalanceDate: '2026-08-01',
      });
    accountId = (await account(AccountType.CHECKING, 'Conta')).body.data.id;
    cardAccountId = (await account(AccountType.CREDIT_CARD, 'Cartão')).body.data.id;

    const categories: CategoryJson[] = (await as('get', '/categories')).body.data;
    for (const category of categories) {
      for (const subcategory of category.subcategories) {
        sub[`${category.name}/${subcategory.name}`] = subcategory.id;
      }
    }

    // CPF válido e único por execução (o banco local acumula pessoas de outros testes).
    const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
    const check = (base: number[]) => {
      const sum = base.reduce(
        (total, digit, index) => total + digit * (base.length + 1 - index),
        0,
      );
      const rest = (sum * 10) % 11;
      return rest === 10 ? 0 : rest;
    };
    digits.push(check(digits));
    digits.push(check(digits));
    father = (
      await as('post', '/people').send({
        name: `Pai ${suffix}`,
        document: digits.join(''),
        pixKey: null,
        notes: null,
      })
    ).body.data;

    await as('put', '/open-finance/credentials').send({
      clientId: `client-${suffix}`,
      clientSecret: FAKE_PLUGGY_SECRET,
    });
    const connectionId = (
      await as('post', '/open-finance/connections').send({
        externalItemId: itemId,
        institutionId: NUBANK,
      })
    ).body.data.id;
    await as('put', `/open-finance/connections/${connectionId}/links`).send({
      links: [
        { externalId: bank, accountId },
        { externalId: card, accountId: cardAccountId },
      ],
    });
    pluggy.transactions.set(bank, [
      pluggyTransaction({
        id: `${bank}-pix`,
        date: `${today}T15:00:00Z`,
        description: `PIX PAI ${suffix}`,
        amount: 500,
        operationType: 'PIX',
        category: 'Transfer',
        categoryId: '05000000',
        payer: { name: 'Pai', documentType: 'CPF', document: father.document },
      }),
    ]);
    pluggy.transactions.set(card, [
      pluggyTransaction({
        id: `${card}-compra`,
        date: `${today}T12:00:00Z`,
        description: `LOJA ${suffix}`,
        amount: 200,
      }),
      pluggyTransaction({
        id: `${card}-estorno`,
        date: `${today}T13:00:00Z`,
        description: `ESTORNO LOJA ${suffix}`,
        amount: -200,
        operationType: 'ESTORNO',
      }),
    ]);
    await as('post', `/open-finance/connections/${connectionId}/sync`);

    pix = await imported(accountId, `PIX PAI ${suffix}`);
    purchase = await imported(cardAccountId, `LOJA ${suffix}`);
    cardRefund = await imported(cardAccountId, `ESTORNO LOJA ${suffix}`);
  });

  afterAll(async () => {
    await app.close();
  });

  it('importa o Pix como receita e o estorno do cartão como reembolso', () => {
    expect(pix.type).toBe(TransactionType.INCOME);
    expect(purchase.amountCents).toBe(-20_000);
    expect(cardRefund.type).toBe(TransactionType.REFUND);
    expect(cardRefund.amountCents).toBe(20_000);
  });

  it('sugere as partes em aberto de quem mandou o Pix e as aceita, revisando como reembolso', async () => {
    const created = await as('post', '/transactions').send({
      accountId,
      type: TransactionType.EXPENSE,
      transactionDate: month.replace(/01$/, '10'),
      referenceMonth: month,
      amountCents: 90_000,
      description: `Farmácia ${suffix}`,
      items: [
        {
          subcategoryId: sub['Saúde/Remédios'] ?? sub['Pet Shop/Remédios'],
          amountCents: 90_000,
          shares: [{ personId: father.id, expectedAmountCents: 30_000 }],
        },
      ],
    });
    expect(created.status).toBe(201);

    const open: OpenShare[] = (await as('get', `/refunds/open-shares?personId=${father.id}`)).body
      .data;
    expect(open).toHaveLength(1);

    const suggestion = (await suggestions()).find((item) => item.refund.id === pix.id);
    expect(suggestion).toMatchObject({
      kind: RefundSuggestionKind.PERSON,
      targetLabel: father.name,
      links: [
        { kind: RefundLinkKind.SHARE, splitShareId: open[0]!.splitShareId, amountCents: 30_000 },
      ],
    });

    const accepted = await as('post', '/refunds/suggestions/accept').send({
      refundId: pix.id,
      targetKey: suggestion!.targetKey,
      updatedAt: pix.updatedAt,
    });
    expect(accepted.status).toBe(201);
    const detail = accepted.body.data as RefundDetail;
    expect(detail.transaction.type).toBe(TransactionType.REFUND);
    expect(detail.links).toEqual([
      expect.objectContaining({ kind: RefundLinkKind.SHARE, amountCents: 30_000 }),
    ]);
    expect(detail.links[0]!.label).toContain(`Farmácia ${suffix}`);

    const stillOpen = (await as('get', `/refunds/open-shares?personId=${father.id}`)).body.data;
    expect(stillOpen).toEqual([]);
  });

  it('o excedente vira crédito ou receita; os vínculos não passam do reembolso', async () => {
    let detail = (await as('get', `/refunds/${pix.id}`)).body.data as RefundDetail;
    const { id: _id, label: _label, ...shareLink } = detail.links[0]!;
    const income = {
      kind: RefundLinkKind.INCOME,
      amountCents: 5_000,
      splitShareId: null,
      transactionItemId: null,
      personId: null,
      incomeSubcategoryId: sub['Outras receitas/Outros'],
    };
    const credit = {
      ...income,
      kind: RefundLinkKind.CREDIT,
      amountCents: 15_000,
      incomeSubcategoryId: null,
      personId: father.id,
    };

    const tooMuch = await as('put', `/refunds/${pix.id}/links`).send({
      links: [shareLink, credit, { ...income, amountCents: 5_001 }],
      updatedAt: detail.transaction.updatedAt,
    });
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.error).toBe(DomainExceptionCode.REFUND_LINKS_INVALID);

    const saved = await as('put', `/refunds/${pix.id}/links`).send({
      links: [shareLink, credit, income],
      updatedAt: detail.transaction.updatedAt,
    });
    expect(saved.status).toBe(200);
    detail = saved.body.data;
    expect(detail.links.map((link) => [link.kind, link.amountCents])).toEqual([
      [RefundLinkKind.SHARE, 30_000],
      [RefundLinkKind.CREDIT, 15_000],
      [RefundLinkKind.INCOME, 5_000],
    ]);
    expect(detail.links[1]!.label).toBe(`Crédito de ${father.name}`);

    const stale = await as('put', `/refunds/${pix.id}/links`).send({
      links: [],
      updatedAt: pix.updatedAt,
    });
    expect(stale.status).toBe(409);
  });

  it('estorno no cartão: sugere a compra e abate o item; o item vinculado não some na edição', async () => {
    const reviewed = await as('post', `/transactions/${purchase.id}/review`).send({
      type: TransactionType.EXPENSE,
      referenceMonth: purchase.referenceMonth,
      description: purchase.description,
      items: [{ subcategoryId: sub['Alimentação/Mercado'], amountCents: 20_000 }],
      updatedAt: purchase.updatedAt,
    });
    expect(reviewed.status).toBe(200);
    purchase = reviewed.body.data;

    const suggestion = (await suggestions()).find((item) => item.refund.id === cardRefund.id);
    expect(suggestion).toMatchObject({
      kind: RefundSuggestionKind.PURCHASE,
      links: [
        {
          kind: RefundLinkKind.ITEM,
          transactionItemId: purchase.items[0]!.id,
          amountCents: 20_000,
        },
      ],
    });
    const accepted = await as('post', '/refunds/suggestions/accept').send({
      refundId: cardRefund.id,
      targetKey: suggestion!.targetKey,
    });
    expect(accepted.status).toBe(201);

    // Sem o id do item, a revisão o apagaria: recusada.
    const dropping = await as('post', `/transactions/${purchase.id}/review`).send({
      type: TransactionType.EXPENSE,
      referenceMonth: purchase.referenceMonth,
      description: `Loja editada ${suffix}`,
      items: [{ subcategoryId: sub['Alimentação/Mercado'], amountCents: 20_000 }],
      updatedAt: purchase.updatedAt,
    });
    expect(dropping.status).toBe(409);
    expect(dropping.body.error).toBe(DomainExceptionCode.REFUND_LINKED);

    const keeping = await as('post', `/transactions/${purchase.id}/review`).send({
      type: TransactionType.EXPENSE,
      referenceMonth: purchase.referenceMonth,
      description: `Loja editada ${suffix}`,
      items: [
        {
          id: purchase.items[0]!.id,
          subcategoryId: sub['Alimentação/Mercado'],
          amountCents: 20_000,
        },
      ],
      updatedAt: purchase.updatedAt,
    });
    expect(keeping.status).toBe(200);
    const links = ((await as('get', `/refunds/${cardRefund.id}`)).body.data as RefundDetail).links;
    expect(links).toEqual([
      expect.objectContaining({ transactionItemId: purchase.items[0]!.id, amountCents: 20_000 }),
    ]);
  });

  it('reembolso lançado à mão e sugestão ignorada', async () => {
    const manual = await as('post', '/transactions').send({
      accountId: cardAccountId,
      type: TransactionType.REFUND,
      transactionDate: today,
      referenceMonth: `${today.slice(0, 7)}-01`,
      amountCents: 1_000,
      description: `Estorno à mão ${suffix}`,
      items: [],
    });
    expect(manual.status).toBe(201);
    expect(manual.body.data.amountCents).toBe(1_000);

    const small = await as('post', '/transactions').send({
      accountId: cardAccountId,
      type: TransactionType.EXPENSE,
      transactionDate: today,
      referenceMonth: `${today.slice(0, 7)}-01`,
      amountCents: 1_000,
      description: `Café ${suffix}`,
      items: [{ subcategoryId: sub['Alimentação/Mercado'], amountCents: 1_000 }],
    });
    expect(small.status).toBe(201);

    const suggestion = (await suggestions()).find((item) => item.refund.id === manual.body.data.id);
    expect(suggestion?.kind).toBe(RefundSuggestionKind.PURCHASE);
    const dismissed = await as('post', '/refunds/suggestions/dismiss').send({
      refundId: manual.body.data.id,
      targetKey: suggestion!.targetKey,
    });
    expect(dismissed.status).toBe(204);
    expect(
      (await suggestions()).some(
        (item) =>
          item.refund.id === manual.body.data.id && item.targetKey === suggestion!.targetKey,
      ),
    ).toBe(false);
  });
});
