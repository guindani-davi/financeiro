import { randomUUID } from 'node:crypto';
import {
  AccountType,
  AdjustmentDirection,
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

const PASSWORD = 'senha-de-teste-bem-longa';
const ITAU = '019ab000-0000-7000-8000-000000000002';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface CategoryJson {
  name: string;
  kind: CategoryKind;
  subcategories: { id: string; name: string }[];
}

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

describe('Transações e privacidade da mesada (e2e, Supabase local)', () => {
  let app: NestExpressApplication;
  const tokens: Record<'ana' | 'bia', string> = { ana: '', bia: '' };
  const ids: Record<'ana' | 'bia', string> = { ana: '', bia: '' };
  let anaAccount: { id: string; updatedAt: string };
  let sharedAccount: string;
  const sub: Record<string, string> = {};
  const suffix = randomUUID().slice(0, 6);

  const as = (who: 'ana' | 'bia', method: Method, path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${tokens[who]}`);

  const expense = (accountId: string, items: [string, number][], description = 'Mercado') => ({
    accountId,
    type: TransactionType.EXPENSE,
    transactionDate: '2026-11-10',
    referenceMonth: '2026-11-01',
    amountCents: items.reduce((sum, [, cents]) => sum + cents, 0),
    description,
    items: items.map(([subcategoryId, amountCents]) => ({ subcategoryId, amountCents })),
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-${who}-${randomUUID()}@example.com`;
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

    const account = await as('ana', 'post', '/accounts').send({
      ownerId: ids.ana,
      institutionId: ITAU,
      type: AccountType.CHECKING,
      nickname: `Conta Ana ${suffix}`,
      openingBalanceCents: 100_000,
      openingBalanceDate: '2026-11-01',
    });
    anaAccount = account.body.data;
    const shared = await as('ana', 'post', '/accounts').send({
      ownerId: null,
      institutionId: ITAU,
      type: AccountType.CHECKING,
      nickname: `Conta casal ${suffix}`,
      openingBalanceCents: 0,
      openingBalanceDate: '2026-11-01',
    });
    sharedAccount = shared.body.data.id;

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

  it('a Bia não vê a mesada da Ana; na mista, vê só a parte visível', async () => {
    const mixed = await as('ana', 'post', '/transactions').send(
      expense(anaAccount.id, [
        [sub['Alimentação/Mercado']!, 10_000],
        [sub['Mesada/Mesada básica']!, 5_000],
      ]),
    );
    expect(mixed.status).toBe(201);
    expect(mixed.body.data.amountCents).toBe(-15_000);

    const allowanceOnly = await as('ana', 'post', '/transactions').send(
      expense(anaAccount.id, [[sub['Mesada/Mesada extra']!, 2_000]], 'Cinema'),
    );
    expect(allowanceOnly.status).toBe(201);

    const asBia = await as('bia', 'get', `/transactions?accountId=${anaAccount.id}`);
    expect(asBia.status).toBe(200);
    expect(asBia.body.data.total).toBe(1);
    expect(asBia.body.data.items[0]).toMatchObject({
      id: mixed.body.data.id,
      amountCents: -10_000,
      items: [{ subcategoryId: sub['Alimentação/Mercado'], isPrivate: false }],
    });

    const detail = await as('bia', 'get', `/transactions/${allowanceOnly.body.data.id}`);
    expect(detail.status).toBe(404);

    const asAna = await as('ana', 'get', `/transactions?accountId=${anaAccount.id}`);
    expect(asAna.body.data.total).toBe(2);

    const balance = await as('bia', 'get', `/accounts/${anaAccount.id}`);
    expect(balance.body.data.balanceCents).toBe(100_000 - 15_000 - 2_000);
  });

  it('só o dono altera transações da própria conta (G1)', async () => {
    const created = await as('ana', 'post', '/transactions').send(
      expense(anaAccount.id, [[sub['Alimentação/Delivery']!, 3_000]]),
    );
    const body = {
      ...expense(anaAccount.id, [[sub['Alimentação/Delivery']!, 3_500]]),
      updatedAt: created.body.data.updatedAt,
    };

    const byBia = await as('bia', 'put', `/transactions/${created.body.data.id}`).send(body);
    expect(byBia.status).toBe(403);
    expect(byBia.body.error).toBe(DomainExceptionCode.TRANSACTION_WRITE_FORBIDDEN);

    const byAna = await as('ana', 'put', `/transactions/${created.body.data.id}`).send(body);
    expect(byAna.status).toBe(200);
    expect(byAna.body.data.amountCents).toBe(-3_500);

    const stale = await as('ana', 'put', `/transactions/${created.body.data.id}`).send(body);
    expect(stale.status).toBe(409);

    const archived = await as(
      'ana',
      'delete',
      `/transactions/${created.body.data.id}?updatedAt=${encodeURIComponent(byAna.body.data.updatedAt)}`,
    );
    expect(archived.status).toBe(204);
    expect((await as('ana', 'get', `/transactions/${created.body.data.id}`)).status).toBe(404);
  });

  it('valida as regras de negócio dos itens', async () => {
    const mismatch = await as('ana', 'post', '/transactions').send({
      ...expense(anaAccount.id, [[sub['Alimentação/Mercado']!, 1_000]]),
      amountCents: 999,
    });
    expect(mismatch.body.error).toBe(DomainExceptionCode.TRANSACTION_ITEMS_SUM_MISMATCH);

    const privateOnShared = await as('bia', 'post', '/transactions').send(
      expense(sharedAccount, [[sub['Mesada/Mesada básica']!, 1_000]]),
    );
    expect(privateOnShared.body.error).toBe(DomainExceptionCode.PRIVATE_ITEM_ON_SHARED_ACCOUNT);

    const wrongKind = await as('ana', 'post', '/transactions').send(
      expense(anaAccount.id, [[sub['Outras receitas/Cashback']!, 1_000]]),
    );
    expect(wrongKind.body.error).toBe(DomainExceptionCode.SUBCATEGORY_KIND_MISMATCH);

    const beforeOpening = await as('ana', 'post', '/transactions').send({
      ...expense(anaAccount.id, [[sub['Alimentação/Mercado']!, 1_000]]),
      transactionDate: '2026-10-31',
    });
    expect(beforeOpening.body.error).toBe(DomainExceptionCode.TRANSACTION_BEFORE_OPENING_BALANCE);
  });

  it('ajuste: sem itens e com o sentido escolhido', async () => {
    const adjustment = await as('bia', 'post', '/transactions').send({
      accountId: sharedAccount,
      type: TransactionType.ADJUSTMENT,
      transactionDate: '2026-11-10',
      referenceMonth: '2026-11-01',
      amountCents: 1_234,
      description: 'Correção de saldo',
      adjustmentDirection: AdjustmentDirection.DECREASE,
      items: [],
    });
    expect(adjustment.status).toBe(201);
    expect(adjustment.body.data.amountCents).toBe(-1_234);
  });

  it('com lançamentos, a conta não troca de dono', async () => {
    const current = (await as('ana', 'get', `/accounts/${anaAccount.id}`)).body.data;
    const response = await as('ana', 'patch', `/accounts/${anaAccount.id}`).send({
      ownerId: null,
      updatedAt: current.updatedAt,
    });
    expect(response.status).toBe(422);
    expect(response.body.error).toBe(DomainExceptionCode.ACCOUNT_HAS_TRANSACTIONS);
  });

  it('reclassifica os itens de uma subcategoria para outra', async () => {
    const category = (
      await as('ana', 'post', '/categories').send({
        kind: CategoryKind.EXPENSE,
        name: `Reclass ${suffix}`,
      })
    ).body.data;
    const [from, to] = await Promise.all(
      ['Antiga', 'Nova'].map(
        async (name) =>
          (
            await as('ana', 'post', `/categories/${category.id}/subcategories`).send({
              name,
              isPrivate: false,
              isEssential: false,
            })
          ).body.data.id as string,
      ),
    );
    await as('ana', 'post', '/transactions').send(expense(anaAccount.id, [[from!, 700]]));
    await as('bia', 'post', '/transactions').send(expense(sharedAccount, [[from!, 300]]));

    const response = await as('bia', 'post', `/subcategories/${from}/reclassify`).send({
      targetSubcategoryId: to,
    });
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ moved: 2 });

    const moved = await as('ana', 'get', `/transactions?subcategoryId=${to}`);
    expect(moved.body.data.total).toBe(2);
  });
  it('filtra por categoria, faixa de valor, pessoa, dono e datas, com a soma do resultado (UC-16)', async () => {
    const person = (
      await as('ana', 'post', '/people').send({
        name: `Mario ${suffix}`,
        pixKey: null,
        notes: null,
      })
    ).body.data as { id: string };
    const day = (description: string, subcategoryId: string, cents: number, personCents = 0) => ({
      accountId: anaAccount.id,
      type: TransactionType.EXPENSE,
      transactionDate: '2031-03-15',
      referenceMonth: '2031-03-01',
      amountCents: cents,
      description: `${description} ${suffix}`,
      items: [
        {
          subcategoryId,
          amountCents: cents,
          ...(personCents && {
            shares: [{ personId: person.id, expectedAmountCents: personCents }],
          }),
        },
      ],
    });
    for (const body of [
      day('Filtro mercado', sub['Alimentação/Mercado']!, 12_000, 6_000),
      day('Filtro gasolina', sub['Transporte/Gasolina']!, 3_000),
      day('Filtro restaurante', sub['Alimentação/Restaurante']!, 800),
    ]) {
      expect((await as('ana', 'post', '/transactions').send(body)).status).toBe(201);
    }
    const categories: (CategoryJson & { id: string })[] = (await as('ana', 'get', '/categories'))
      .body.data;
    const food = categories.find((category) => category.name === 'Alimentação')!.id;

    const list = async (query: string) => {
      const response = await as('ana', 'get', `/transactions?accountId=${anaAccount.id}&${query}`);
      expect(response.status).toBe(200);
      const data = response.body.data as {
        items: { description: string }[];
        sumCents: number;
      };
      return {
        names: data.items.map((item) => item.description.replace(` ${suffix}`, '')).sort(),
        sumCents: data.sumCents,
      };
    };

    expect(await list(`referenceMonth=2031-03-01&categoryId=${food}`)).toEqual({
      names: ['Filtro mercado', 'Filtro restaurante'],
      sumCents: -12_800,
    });
    expect(
      (await list('referenceMonth=2031-03-01&amountMinCents=1000&amountMaxCents=5000')).names,
    ).toEqual(['Filtro gasolina']);
    expect((await list(`referenceMonth=2031-03-01&personId=${person.id}`)).names).toEqual([
      'Filtro mercado',
    ]);
    expect((await list(`referenceMonth=2031-03-01&owner=${ids.ana}`)).sumCents).toBe(-15_800);
    expect((await list('dateFrom=2031-03-14&dateTo=2031-03-16')).names).toEqual([
      'Filtro gasolina',
      'Filtro mercado',
      'Filtro restaurante',
    ]);

    // O CSV usa os mesmos filtros.
    const csv = await as(
      'ana',
      'get',
      `/transactions/export?accountId=${anaAccount.id}&referenceMonth=2031-03-01&categoryId=${food}`,
    );
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('Filtro restaurante');
    expect(csv.text).not.toContain('Filtro gasolina');

    for (const invalid of [
      'referenceMonth=2031-03-01&dateFrom=2031-03-01',
      'dateFrom=2031-03-20&dateTo=2031-03-10',
      'amountMinCents=5000&amountMaxCents=1000',
      'amountMinCents=-1',
    ]) {
      const response = await as('ana', 'get', `/transactions?${invalid}`);
      expect(response.status).toBe(400);
      expect(response.body.error).toBe(DomainExceptionCode.VALIDATION_FAILED);
    }
  });
});
