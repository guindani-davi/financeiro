import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CategoryKind,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  DomainExceptionCode,
  MatchKind,
  type MatchSuggestion,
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

interface TransactionJson {
  id: string;
  description: string;
  type: TransactionType;
  transferId: string | null;
  reviewStatus: ReviewStatus;
  items: { subcategoryId: string; amountCents: number }[];
  updatedAt: string;
}

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

describe('Casamentos de transações (e2e, Pluggy falso)', () => {
  let app: NestExpressApplication;
  const pluggy = new FakePluggyClient();
  const suffix = randomUUID().slice(0, 8);
  const item1 = `item-${randomUUID()}`;
  const item2 = `item-${randomUUID()}`;
  const users: Record<'ana' | 'bia', { id: string; token: string }> = {
    ana: { id: '', token: '' },
    bia: { id: '', token: '' },
  };
  let accountA: string;
  let accountB: string;
  let cardId: string;
  let expenseSub: string;
  let manualId: string;

  const api = () => request(app.getHttpServer());
  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'put', path: string) =>
    api()[method](`/api${path}`).set('Authorization', `Bearer ${users[who].token}`);
  const suggestions = async (who: 'ana' | 'bia'): Promise<MatchSuggestion[]> =>
    (await as(who, 'get', '/matches')).body.data;
  const mine = (list: MatchSuggestion[]) =>
    list.filter((s) => [accountA, accountB, cardId].includes(s.first.accountId));
  const ref = (s: MatchSuggestion) => ({
    kind: s.kind,
    firstId: s.first.id,
    secondId: s.second.id,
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
      const email = `e2e-match-${who}-${randomUUID()}@example.com`;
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
    expenseSub = categories
      .filter((category) => category.kind === CategoryKind.EXPENSE)
      .flatMap((category) => category.subcategories)
      .find((sub) => !sub.isPrivate && sub.archivedAt === null)!.id;

    await as('ana', 'put', '/open-finance/credentials').send({
      clientId: `client-${suffix}`,
      clientSecret: FAKE_PLUGGY_SECRET,
    });
    const connect = async (itemId: string) =>
      (
        await as('ana', 'post', '/open-finance/connections').send({
          externalItemId: itemId,
          institutionId: NUBANK,
        })
      ).body.data.id as string;
    const account = async (type: AccountType, nickname: string) =>
      (
        await as('ana', 'post', '/accounts').send({
          ownerId: users.ana.id,
          institutionId: NUBANK,
          type,
          nickname: `${nickname} ${suffix}`,
          openingBalanceCents: 0,
          openingBalanceDate: '2026-10-31',
        })
      ).body.data.id as string;
    const c1 = await connect(item1);
    const c2 = await connect(item2);
    accountA = await account(AccountType.CHECKING, 'Conta A');
    accountB = await account(AccountType.CHECKING, 'Conta B');
    cardId = await account(AccountType.CREDIT_CARD, 'Cartão');
    await as('ana', 'put', `/open-finance/connections/${c1}/links`).send({
      links: [
        { externalId: `${item1}-bank`, accountId: accountA },
        { externalId: `${item1}-card`, accountId: cardId },
      ],
    });
    await as('ana', 'put', `/open-finance/connections/${c2}/links`).send({
      links: [{ externalId: `${item2}-bank`, accountId: accountB }],
    });

    // Lançamento manual que a importada repete.
    manualId = (
      await as('ana', 'post', '/transactions').send({
        accountId: accountA,
        type: TransactionType.EXPENSE,
        transactionDate: '2026-11-07',
        referenceMonth: '2026-11-01',
        amountCents: 4_590,
        description: 'Pizza com os amigos',
        items: [{ subcategoryId: expenseSub, amountCents: 4_590 }],
      })
    ).body.data.id;

    pluggy.transactions.set(`${item1}-bank`, [
      pluggyTransaction({
        id: `${item1}-t`,
        date: '2026-11-05T15:00:00Z',
        amount: -500,
        description: 'PIX ENVIADO',
      }),
      pluggyTransaction({
        id: `${item1}-f`,
        date: '2026-11-10T15:00:00Z',
        amount: -800,
        description: 'PAGAMENTO FATURA',
        operationType: 'PAGAMENTO_FATURA',
      }),
      pluggyTransaction({
        id: `${item1}-p`,
        date: '2026-11-08T15:00:00Z',
        amount: -45.9,
        description: 'IFOOD PIZZA',
      }),
    ]);
    pluggy.transactions.set(`${item1}-card`, [
      pluggyTransaction({
        id: `${item1}-cp`,
        date: '2026-11-11T15:00:00Z',
        amount: -800,
        description: 'PAGAMENTO RECEBIDO',
        categoryId: '05100000',
      }),
    ]);
    pluggy.transactions.set(`${item2}-bank`, [
      pluggyTransaction({
        id: `${item2}-t`,
        date: '2026-11-06T15:00:00Z',
        amount: 500,
        description: 'PIX RECEBIDO',
      }),
    ]);
    await as('ana', 'post', `/open-finance/connections/${c1}/sync`);
    await as('ana', 'post', `/open-finance/connections/${c2}/sync`);
  });

  afterAll(async () => {
    await app.close();
  });

  it('sugere transferência, pagamento de fatura e lançamento repetido, só para a dona', async () => {
    const list = mine(await suggestions('ana'));
    expect(list.map((s) => [s.kind, s.first.description, s.second.description]).sort()).toEqual([
      [MatchKind.CARD_BILL_PAYMENT, 'PAGAMENTO FATURA', 'PAGAMENTO RECEBIDO'],
      [MatchKind.MANUAL_DUPLICATE, 'IFOOD PIZZA', 'Pizza com os amigos'],
      [MatchKind.TRANSFER, 'PIX ENVIADO', 'PIX RECEBIDO'],
    ]);
    expect(mine(await suggestions('bia'))).toEqual([]);
  });

  it('aceitar a transferência liga as duas pontas, mesmo com datas diferentes do banco', async () => {
    const transfer = mine(await suggestions('ana')).find((s) => s.kind === MatchKind.TRANSFER)!;
    const accepted = await as('ana', 'post', '/matches/accept').send({
      ...ref(transfer),
      firstUpdatedAt: transfer.first.updatedAt,
      secondUpdatedAt: transfer.second.updatedAt,
    });
    expect(accepted.status).toBe(204);

    const out: TransactionJson = (await as('ana', 'get', `/transactions/${transfer.first.id}`)).body
      .data;
    const inn: TransactionJson = (await as('ana', 'get', `/transactions/${transfer.second.id}`))
      .body.data;
    expect(out).toMatchObject({
      type: TransactionType.TRANSFER,
      reviewStatus: ReviewStatus.REVIEWED,
    });
    expect(inn.transferId).toBe(out.transferId);
    expect(out.transferId).not.toBeNull();
  });

  it('o lançamento repetido: a importada herda itens e descrição; a manual sai', async () => {
    const duplicate = mine(await suggestions('ana')).find(
      (s) => s.kind === MatchKind.MANUAL_DUPLICATE,
    )!;
    const accepted = await as('ana', 'post', '/matches/accept').send({
      ...ref(duplicate),
      firstUpdatedAt: duplicate.first.updatedAt,
      secondUpdatedAt: duplicate.second.updatedAt,
    });
    expect(accepted.status).toBe(204);

    const imported: TransactionJson = (
      await as('ana', 'get', `/transactions/${duplicate.first.id}`)
    ).body.data;
    expect(imported).toMatchObject({
      description: 'Pizza com os amigos',
      type: TransactionType.EXPENSE,
      reviewStatus: ReviewStatus.REVIEWED,
      items: [{ subcategoryId: expenseSub, amountCents: 4_590 }],
    });
    expect((await as('ana', 'get', `/transactions/${manualId}`)).status).toBe(404);
  });

  it('ignorar tira a sugestão; aceitar uma que não existe mais responde 409', async () => {
    const bill = mine(await suggestions('ana')).find(
      (s) => s.kind === MatchKind.CARD_BILL_PAYMENT,
    )!;

    const byBia = await as('bia', 'post', '/matches/dismiss').send(ref(bill));
    expect(byBia.status).toBe(409);
    expect(byBia.body.error).toBe(DomainExceptionCode.MATCH_NOT_AVAILABLE);

    expect((await as('ana', 'post', '/matches/dismiss').send(ref(bill))).status).toBe(204);
    expect(mine(await suggestions('ana'))).toEqual([]);

    const late = await as('ana', 'post', '/matches/accept').send({
      ...ref(bill),
      firstUpdatedAt: bill.first.updatedAt,
      secondUpdatedAt: bill.second.updatedAt,
    });
    expect(late.status).toBe(409);
  });
});
