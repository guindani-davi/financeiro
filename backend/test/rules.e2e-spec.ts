import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CategoryKind,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  DomainExceptionCode,
  ReviewStatus,
  RuleDirection,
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

interface TransactionJson {
  id: string;
  description: string;
  type: TransactionType;
  reviewStatus: ReviewStatus;
  items: { subcategoryId: string; amountCents: number }[];
}

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

/** Só os campos que o PATCH aceita. */
const editable = (rule: Record<string, unknown>) => ({
  name: rule['name'],
  priority: rule['priority'],
  isActive: rule['isActive'],
  conditions: rule['conditions'],
  actions: rule['actions'],
  updatedAt: rule['updatedAt'],
});

const noConditions = {
  accountId: null,
  descriptionContains: null,
  providerCategory: null,
  counterpartyDocument: null,
  direction: null,
  minAmountCents: null,
  maxAmountCents: null,
};

describe('Regras automáticas (e2e, Pluggy falso)', () => {
  let app: NestExpressApplication;
  const pluggy = new FakePluggyClient();
  const suffix = randomUUID().slice(0, 8);
  const itemId = `item-${randomUUID()}`;
  const bank = `${itemId}-bank`;
  const users: Record<'ana' | 'bia', { id: string; token: string }> = {
    ana: { id: '', token: '' },
    bia: { id: '', token: '' },
  };
  let connectionId: string;
  let checkingId: string;
  let publicSub: string;
  let privateSub: string;
  let incomeSub: string;

  const api = () => request(app.getHttpServer());
  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'patch' | 'put', path: string) =>
    api()[method](`/api${path}`).set('Authorization', `Bearer ${users[who].token}`);
  const byDescription = async (description: string): Promise<TransactionJson> =>
    (await as('ana', 'get', `/transactions?accountId=${checkingId}`)).body.data.items.find(
      (item: TransactionJson) => item.description === description,
    );
  const rule = (who: 'ana' | 'bia', body: object) =>
    as(who, 'post', '/rules').send({
      name: `Regra ${suffix}`,
      priority: 100,
      isActive: true,
      conditions: noConditions,
      actions: { type: null, subcategoryId: null, markReviewed: false },
      ...body,
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IPluggyClient)
      .useValue(pluggy)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-rules-${who}-${randomUUID()}@example.com`;
      const user = await app
        .get(IUsersService)
        .create({ name: `E2E ${who} ${suffix}`, email, password: PASSWORD }, null);
      const login = await api()
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      users[who] = { id: user.id, token: login.body.data.accessToken };
    }

    const categories: {
      kind: CategoryKind;
      subcategories: { id: string; isPrivate: boolean; archivedAt: string | null }[];
    }[] = (await as('ana', 'get', '/categories')).body.data;
    const pick = (kind: CategoryKind, isPrivate: boolean) =>
      categories
        .filter((category) => category.kind === kind)
        .flatMap((category) => category.subcategories)
        .find((sub) => sub.isPrivate === isPrivate && sub.archivedAt === null)!.id;
    publicSub = pick(CategoryKind.EXPENSE, false);
    privateSub = pick(CategoryKind.EXPENSE, true);
    incomeSub = pick(CategoryKind.INCOME, false);

    await as('ana', 'put', '/open-finance/credentials').send({
      clientId: `client-${suffix}`,
      clientSecret: FAKE_PLUGGY_SECRET,
    });
    connectionId = (
      await as('ana', 'post', '/open-finance/connections').send({
        externalItemId: itemId,
        institutionId: NUBANK,
      })
    ).body.data.id;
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
    await as('ana', 'put', `/open-finance/connections/${connectionId}/links`).send({
      links: [{ externalId: bank, accountId: checkingId }],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('valida: ao menos uma condição, uma ação e subcategoria do tipo certo', async () => {
    const empty = await rule('ana', {
      actions: { type: null, subcategoryId: publicSub, markReviewed: false },
    });
    expect(empty.status).toBe(400);
    expect(empty.body.error).toBe(DomainExceptionCode.VALIDATION_FAILED);

    const wrongKind = await rule('ana', {
      conditions: { ...noConditions, descriptionContains: 'x' },
      actions: { type: TransactionType.INCOME, subcategoryId: publicSub, markReviewed: false },
    });
    expect(wrongKind.body.error).toBe(DomainExceptionCode.SUBCATEGORY_KIND_MISMATCH);
  });

  it('a regra comum é do casal; a que leva à mesada só a dona vê', async () => {
    const shared = await rule('ana', {
      name: `Delivery ${suffix}`,
      priority: 10,
      conditions: { ...noConditions, descriptionContains: `ifood ${suffix}` },
      actions: { type: null, subcategoryId: publicSub, markReviewed: true },
    });
    expect(shared.status).toBe(201);
    expect(shared.body.data).toMatchObject({ isPrivate: false, ownerId: users.ana.id });

    const allowance = await rule('ana', {
      name: `Mesada ${suffix}`,
      priority: 20,
      conditions: {
        ...noConditions,
        descriptionContains: `loja ${suffix}`,
        direction: RuleDirection.OUT,
      },
      actions: { type: TransactionType.EXPENSE, subcategoryId: privateSub, markReviewed: false },
    });
    expect(allowance.body.data.isPrivate).toBe(true);

    const forBia = (await as('bia', 'get', '/rules')).body.data.map((r: { id: string }) => r.id);
    expect(forBia).toContain(shared.body.data.id);
    expect(forBia).not.toContain(allowance.body.data.id);

    const edit = await as('bia', 'patch', `/rules/${allowance.body.data.id}`).send({
      ...editable(allowance.body.data),
    });
    expect(edit.status).toBe(404);
  });

  it('na sincronização, a primeira regra que casa classifica a transação nova', async () => {
    pluggy.transactions.set(bank, [
      pluggyTransaction({
        id: `${bank}-1`,
        date: '2026-11-05T15:00:00Z',
        amount: -45.9,
        description: `IFOOD ${suffix.toUpperCase()} *Pizza`,
      }),
      pluggyTransaction({
        id: `${bank}-2`,
        date: '2026-11-06T15:00:00Z',
        amount: -120,
        description: `Loja ${suffix}`,
      }),
      pluggyTransaction({
        id: `${bank}-3`,
        date: '2026-11-07T15:00:00Z',
        amount: 300,
        description: `Reembolso ${suffix}`,
      }),
    ]);
    const sync = await as('ana', 'post', `/open-finance/connections/${connectionId}/sync`);
    expect(sync.body.data.inserted).toBe(3);

    expect(await byDescription(`IFOOD ${suffix.toUpperCase()} *Pizza`)).toMatchObject({
      reviewStatus: ReviewStatus.REVIEWED,
      items: [{ subcategoryId: publicSub, amountCents: 4_590 }],
    });
    // A da mesada ganha o item mas continua para revisar (a regra não manda marcar).
    expect(await byDescription(`Loja ${suffix}`)).toMatchObject({
      reviewStatus: ReviewStatus.PENDING,
      items: [{ subcategoryId: privateSub, amountCents: 12_000 }],
    });
    expect(await byDescription(`Reembolso ${suffix}`)).toMatchObject({
      reviewStatus: ReviewStatus.PENDING,
      items: [],
    });
  });

  it('"Aplicar regras" classifica as que estão na caixa de entrada sem itens', async () => {
    const created = await rule('ana', {
      name: `Reembolsos ${suffix}`,
      conditions: { ...noConditions, descriptionContains: `reembolso ${suffix}` },
      actions: { type: TransactionType.INCOME, subcategoryId: incomeSub, markReviewed: true },
    });
    expect(created.status).toBe(201);

    const applied = await as('ana', 'post', '/rules/apply');
    expect(applied.status).toBe(200);
    expect(applied.body.data).toEqual({ classified: 1, reviewed: 1 });
    expect(await byDescription(`Reembolso ${suffix}`)).toMatchObject({
      reviewStatus: ReviewStatus.REVIEWED,
      items: [{ subcategoryId: incomeSub, amountCents: 30_000 }],
    });

    // Arquivar: some da lista.
    const archived = await as('ana', 'patch', `/rules/${created.body.data.id}`).send({
      ...editable(created.body.data),
      archived: true,
    });
    expect(archived.status).toBe(200);
    const ids = (await as('ana', 'get', '/rules')).body.data.map((r: { id: string }) => r.id);
    expect(ids).not.toContain(created.body.data.id);
  });
});
