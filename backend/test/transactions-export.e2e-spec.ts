import { randomUUID } from 'node:crypto';
import {
  AccountType,
  AdjustmentDirection,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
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
  subcategories: { id: string; name: string }[];
}

describe('CSV dos lançamentos (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  const tokens: Record<'me' | 'partner', string> = { me: '', partner: '' };
  const ids: Record<string, string> = {};

  const as = (who: 'me' | 'partner', method: 'get' | 'post', path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${tokens[who]}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['me', 'partner'] as const) {
      const email = `e2e-csv-${who}-${randomUUID()}@example.com`;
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

    const account = async (who: 'me' | 'partner', ownerId: string | null) =>
      (
        await as(who, 'post', '/accounts').send({
          ownerId,
          institutionId: NUBANK,
          type: AccountType.CHECKING,
          nickname: `CSV ${who} ${suffix}`,
          openingBalanceCents: 0,
          openingBalanceDate: '2034-01-01',
        })
      ).body.data.id as string;
    ids['shared'] = await account('me', null);
    ids['partnerAccount'] = await account('partner', ids['partner']!);

    const categories: CategoryJson[] = (await as('me', 'get', '/categories')).body.data;
    const sub = (name: string) =>
      categories.flatMap((category) => category.subcategories).find((item) => item.name === name)!
        .id;

    await as('me', 'post', '/transactions').send({
      accountId: ids['shared'],
      type: TransactionType.EXPENSE,
      transactionDate: '2034-01-05',
      referenceMonth: '2034-01-01',
      amountCents: 15_050,
      description: `Mercado; feira ${suffix}`,
      items: [{ subcategoryId: sub('Mercado'), amountCents: 15_050 }],
    });
    // 101 ajustes: o CSV passa de uma página da lista (100).
    for (let index = 0; index < 101; index++) {
      await as('me', 'post', '/transactions').send({
        accountId: ids['shared'],
        type: TransactionType.ADJUSTMENT,
        adjustmentDirection: AdjustmentDirection.INCREASE,
        transactionDate: '2034-01-06',
        referenceMonth: '2034-01-01',
        amountCents: 100 + index,
        description: `Ajuste ${index} ${suffix}`,
        items: [],
      });
    }
    // A mesada da outra pessoa, na conta dela.
    await as('partner', 'post', '/transactions').send({
      accountId: ids['partnerAccount'],
      type: TransactionType.EXPENSE,
      transactionDate: '2034-01-07',
      referenceMonth: '2034-01-01',
      amountCents: 8_000,
      description: `Segredo ${suffix}`,
      items: [{ subcategoryId: sub('Mesada básica'), amountCents: 8_000 }],
    });
  }, 60_000);

  afterAll(async () => {
    await app.close();
  });

  it('baixa o CSV com todos os lançamentos do filtro, no formato do Excel', async () => {
    const response = await as(
      'me',
      'get',
      `/transactions/export?referenceMonth=2034-01-01&accountId=${ids['shared']}`,
    );
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toContain('lancamentos-2034-01.csv');
    const lines = response.text.split('\r\n').filter((line) => line !== '');
    expect(lines[0]!.startsWith(`${String.fromCharCode(0xfeff)}Data;Competência;Conta`)).toBe(true);
    expect(lines).toHaveLength(1 + 1 + 101);
    expect(lines).toContainEqual(
      `05/01/2034;01/2034;CSV me ${suffix};Despesa;"Mercado; feira ${suffix}";Alimentação;Mercado;-150,50;-150,50;;`,
    );
  });

  it('a mesada da outra pessoa não entra (G37)', async () => {
    const response = await as('me', 'get', '/transactions/export?referenceMonth=2034-01-01');
    expect(response.text).not.toContain(`Segredo ${suffix}`);
    const own = await as('partner', 'get', '/transactions/export?referenceMonth=2034-01-01');
    expect(own.text).toContain(`Segredo ${suffix}`);
  });
});
