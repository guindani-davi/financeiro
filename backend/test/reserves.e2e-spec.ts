import { randomUUID } from 'node:crypto';
import {
  AccountType,
  AllowanceKind,
  type AllowanceSummary,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  type Account,
  InvestmentMovementKind,
  type MonthDashboard,
  ReserveShareKind,
  type ReserveSummary,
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

/** Dia `delta` dias a partir de hoje (UTC basta para o teste). */
function day(delta: number): string {
  return new Date(Date.now() + delta * 86_400_000).toISOString().slice(0, 10);
}

describe('Reservas e destinação da mesada (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  let token: string;
  let userId: string;
  let checking: string;
  let box: string;
  let reserveId: string;
  let depositId: string;

  const opening = day(-40);
  const thisMonth = `${day(0).slice(0, 7)}-01`;

  const as = (method: 'get' | 'post' | 'patch' | 'delete', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  const reserve = async (): Promise<ReserveSummary> =>
    ((await as('get', '/reserves')).body.data as ReserveSummary[]).find(
      (item) => item.reserve.id === reserveId,
    )!;

  const accumulated = async (): Promise<number> => {
    const summary: AllowanceSummary = (
      await as('get', `/allowances/summary?referenceMonth=${thisMonth}`)
    ).body.data;
    return summary.people.find((person) => person.userId === userId)!.accumulatedCents;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-reserves-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E reservas ${suffix}`, email, password: PASSWORD }, null);
    userId = user.id;
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;

    const account = async (type: AccountType, openingBalanceCents: number) =>
      (
        await as('post', '/accounts').send({
          ownerId: userId,
          institutionId: NUBANK,
          type,
          nickname: `${type} ${suffix}`,
          openingBalanceCents,
          openingBalanceDate: opening,
        })
      ).body.data.id as string;
    checking = await account(AccountType.CHECKING, 500_000);
    box = await account(AccountType.INVESTMENT, 100_000);

    const deposit = await as('post', `/investments/${box}/movements`).send({
      kind: InvestmentMovementKind.DEPOSIT,
      movementDate: day(-3),
      grossCents: 50_000,
      counterpartAccountId: checking,
    });
    depositId = deposit.body.data.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('a reserva soma a parte da caixinha vinculada (G31)', async () => {
    const created = await as('post', '/reserves').send({
      name: `Emergência ${suffix}`,
      description: null,
      targetCents: 300_000,
      targetDate: null,
      priority: 0,
    });
    expect(created.status).toBe(201);
    reserveId = created.body.data.reserve.id;

    const linked = await as('post', `/reserves/${reserveId}/links`).send({
      accountId: box,
      shareKind: ReserveShareKind.FULL,
      shareValue: null,
      validFrom: opening,
    });
    expect(linked.status).toBe(201);
    expect(linked.body.data).toMatchObject({ balanceCents: 150_000, percentOfTarget: 50 });

    const again = await as('post', `/reserves/${reserveId}/links`).send({
      accountId: box,
      shareKind: ReserveShareKind.PERCENT,
      shareValue: 5_000,
      validFrom: day(-1),
    });
    expect(again.status).toBe(422);
  });

  it('trocar o vínculo encerra o atual; o histórico continua', async () => {
    const link = (await reserve()).links[0]!;
    const ended = await as('patch', `/reserves/${reserveId}/links/${link.id}`).send({
      validTo: day(-1),
    });
    expect(ended.status).toBe(200);
    await as('post', `/reserves/${reserveId}/links`).send({
      accountId: box,
      shareKind: ReserveShareKind.PERCENT,
      shareValue: 6_000,
      validFrom: day(-1),
    });
    const data = await reserve();
    expect(data.balanceCents).toBe(90_000);
    expect(data.links.map((item) => item.validTo)).toEqual([null, day(-1)]);
    // A evolução começa no mês do primeiro vínculo.
    expect(data.months[0]!.referenceMonth).toBe(`${opening.slice(0, 7)}-01`);
  });

  it('o Início mostra a reserva e o patrimônio', async () => {
    const dashboard: MonthDashboard = (await as('get', `/dashboard?referenceMonth=${thisMonth}`))
      .body.data;
    expect(dashboard.reserves).toContainEqual(
      expect.objectContaining({ reserveId, balanceCents: 90_000, percentOfTarget: 30 }),
    );
    const accounts: Account[] = (await as('get', '/accounts')).body.data;
    const expected = accounts
      .filter(
        (account) =>
          account.archivedAt === null &&
          [
            AccountType.CHECKING,
            AccountType.BENEFIT,
            AccountType.INVESTMENT,
            AccountType.CREDIT_CARD,
            AccountType.FINANCING,
          ].includes(account.type),
      )
      .reduce((sum, account) => sum + account.balanceCents, 0);
    expect(dashboard.netWorthCents).toBe(expected);
  });

  it('destinar a sobra sai do acumulado; desfazer devolve (UC-37)', async () => {
    await as('post', '/allowances').send({
      userId,
      kind: AllowanceKind.BASIC,
      validFrom: thisMonth,
      amountCents: 30_000,
    });
    expect(await accumulated()).toBe(30_000);

    const candidates = (await as('get', '/allowances/allocations/candidates')).body.data;
    expect(candidates).toContainEqual(
      expect.objectContaining({
        investmentMovementId: depositId,
        availableCents: 50_000,
        reserves: [{ id: reserveId, name: `Emergência ${suffix}` }],
      }),
    );

    const tooMuch = await as('post', '/allowances/allocations').send({
      reserveId,
      investmentMovementId: depositId,
      amountCents: 30_001,
    });
    expect(tooMuch.status).toBe(400);

    const allocated = await as('post', '/allowances/allocations').send({
      reserveId,
      investmentMovementId: depositId,
      amountCents: 20_000,
    });
    expect(allocated.status).toBe(201);
    expect(await accumulated()).toBe(10_000);

    const undone = await as('delete', `/allowances/allocations/${allocated.body.data.id}`);
    expect(undone.status).toBe(204);
    expect(await accumulated()).toBe(30_000);
  });

  it('excluir o aporte desfaz as destinações dele', async () => {
    const allocated = await as('post', '/allowances/allocations').send({
      reserveId,
      investmentMovementId: depositId,
      amountCents: 5_000,
    });
    expect(allocated.status).toBe(201);
    await as('delete', `/investments/${box}/movements/${depositId}`);
    expect(await accumulated()).toBe(30_000);
  });
});
