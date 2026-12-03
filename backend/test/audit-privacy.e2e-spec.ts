import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CategoryKind,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  DomainExceptionCode,
  TransactionType,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

/** Correções da auditoria de segurança (run-1) que passam pela API. */
const PASSWORD = 'senha-de-teste-bem-longa';
const ITAU = '019ab000-0000-7000-8000-000000000002';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface CategoryJson {
  name: string;
  subcategories: { id: string; name: string }[];
}

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

describe('Correções de privacidade da auditoria (e2e, Supabase local)', () => {
  let app: NestExpressApplication;
  const tokens: Record<'ana' | 'bia', string> = { ana: '', bia: '' };
  const ids: Record<'ana' | 'bia', string> = { ana: '', bia: '' };
  const sub: Record<string, string> = {};
  const suffix = randomUUID().slice(0, 6);
  let anaAccount: string;
  let financing: string;

  const as = (who: 'ana' | 'bia', method: Method, path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${tokens[who]}`);

  const expense = (
    accountId: string,
    date: string,
    items: { subcategoryId: string; amountCents: number; shares?: unknown[] }[],
    description: string,
  ) => ({
    accountId,
    type: TransactionType.EXPENSE,
    transactionDate: date,
    referenceMonth: `${date.slice(0, 7)}-01`,
    amountCents: items.reduce((sum, item) => sum + item.amountCents, 0),
    description,
    items,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-audit-${who}-${randomUUID()}@example.com`;
      const user = await app
        .get(IUsersService)
        .create({ name: `${who} ${suffix}`, email, password: PASSWORD }, null);
      ids[who] = user.id;
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      tokens[who] = login.body.data.accessToken;
    }

    const account = async (who: 'ana' | 'bia', type: AccountType, ownerId: string | null) =>
      (
        await as(who, 'post', '/accounts').send({
          ownerId,
          institutionId: ITAU,
          type,
          nickname: `${type} ${who} ${suffix}`,
          openingBalanceCents: 0,
          openingBalanceDate: '2026-01-01',
        })
      ).body.data.id as string;
    anaAccount = await account('ana', AccountType.CHECKING, ids.ana);
    financing = await account('bia', AccountType.FINANCING, null);

    const contract = await as('bia', 'put', `/financing/${financing}/contract`).send({
      principalCents: 30_000_000,
      contractDate: '2025-01-15',
      annualRateBp: 950,
      termMonths: 360,
      initialBalanceCents: 21_000_000,
      firstInstallmentNumber: 13,
      firstDueDate: '2026-02-10',
    });
    expect(contract.status).toBe(200);

    const categories: CategoryJson[] = (await as('ana', 'get', '/categories')).body.data;
    for (const category of categories) {
      for (const subcategory of category.subcategories) {
        sub[`${category.name}/${subcategory.name}`] = subcategory.id;
      }
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('payment-candidates não traz despesa da outra pessoa com item da mesada', async () => {
    // Valores únicos para não cruzar com outros testes no mesmo banco.
    const cents = 300_000 + Math.floor(Math.random() * 90_000);
    const allowanceOnly = await as('ana', 'post', '/transactions').send(
      expense(
        anaAccount,
        '2026-03-05',
        [{ subcategoryId: sub['Mesada/Mesada básica']!, amountCents: cents }],
        `Mesada ${suffix}`,
      ),
    );
    const mixed = await as('ana', 'post', '/transactions').send(
      expense(
        anaAccount,
        '2026-03-06',
        [
          { subcategoryId: sub['Alimentação/Mercado']!, amountCents: 1_000 },
          { subcategoryId: sub['Mesada/Mesada extra']!, amountCents: cents - 1_000 },
        ],
        `Mista ${suffix}`,
      ),
    );
    const visible = await as('ana', 'post', '/transactions').send(
      expense(
        anaAccount,
        '2026-03-07',
        [{ subcategoryId: sub['Alimentação/Mercado']!, amountCents: cents }],
        `Mercado ${suffix}`,
      ),
    );
    for (const created of [allowanceOnly, mixed, visible]) expect(created.status).toBe(201);

    const query = { dueDate: '2026-03-10', totalCents: cents };
    const asBia = (
      await as('bia', 'get', `/financing/${financing}/payment-candidates`).query(query)
    ).body.data as { transactionId: string }[];
    const biaIds = asBia.map((candidate) => candidate.transactionId);
    expect(biaIds).toContain(visible.body.data.id);
    expect(biaIds).not.toContain(allowanceOnly.body.data.id);
    expect(biaIds).not.toContain(mixed.body.data.id);

    const asAna = (
      await as('ana', 'get', `/financing/${financing}/payment-candidates`).query(query)
    ).body.data as { transactionId: string }[];
    expect(asAna.map((candidate) => candidate.transactionId)).toEqual(
      expect.arrayContaining([
        allowanceOnly.body.data.id,
        mixed.body.data.id,
        visible.body.data.id,
      ]),
    );
  });

  it('não deixa tornar privada uma subcategoria com rateio', async () => {
    const category = (
      await as('ana', 'post', '/categories').send({
        kind: CategoryKind.EXPENSE,
        name: `Auditoria ${suffix}`,
      })
    ).body.data as { id: string };
    const created = await as('ana', 'post', `/categories/${category.id}/subcategories`).send({
      name: 'Com rateio',
      isPrivate: false,
      isEssential: false,
    });
    const person = await as('ana', 'post', '/people').send({
      name: `Pai ${suffix}`,
      pixKey: null,
      notes: null,
    });
    expect(person.status).toBe(201);

    const purchase = await as('ana', 'post', '/transactions').send(
      expense(
        anaAccount,
        '2026-03-08',
        [
          {
            subcategoryId: created.body.data.id,
            amountCents: 4_000,
            shares: [{ personId: person.body.data.id, expectedAmountCents: 2_000 }],
          },
        ],
        `Rateio ${suffix}`,
      ),
    );
    expect(purchase.status).toBe(201);

    const flip = await as('ana', 'patch', `/subcategories/${created.body.data.id}`).send({
      isPrivate: true,
      updatedAt: created.body.data.updatedAt,
    });
    expect(flip.status).toBe(422);
    expect(flip.body.error).toBe(DomainExceptionCode.SUBCATEGORY_HAS_SHARES);
  });

  it('cada um só muda a visibilidade de subcategoria sem lançamentos da outra pessoa (G39)', async () => {
    const category = (
      await as('ana', 'post', '/categories').send({
        kind: CategoryKind.EXPENSE,
        name: `Mesada G39 ${suffix}`,
      })
    ).body.data as { id: string };
    const created = (
      await as('ana', 'post', `/categories/${category.id}/subcategories`).send({
        name: 'Da Ana',
        isPrivate: true,
        isEssential: false,
      })
    ).body.data as { id: string; updatedAt: string };

    const purchase = await as('ana', 'post', '/transactions').send(
      expense(
        anaAccount,
        '2026-03-09',
        [{ subcategoryId: created.id, amountCents: 2_500 }],
        `Mesada G39 ${suffix}`,
      ),
    );
    expect(purchase.status).toBe(201);

    const byBia = await as('bia', 'patch', `/subcategories/${created.id}`).send({
      isPrivate: false,
      updatedAt: created.updatedAt,
    });
    expect(byBia.status).toBe(422);
    expect(byBia.body.error).toBe(DomainExceptionCode.SUBCATEGORY_USED_BY_OTHER_OWNER);

    const byAna = await as('ana', 'patch', `/subcategories/${created.id}`).send({
      isPrivate: false,
      updatedAt: created.updatedAt,
    });
    expect(byAna.status).toBe(200);
    expect(byAna.body.data.isPrivate).toBe(false);
  });
});
