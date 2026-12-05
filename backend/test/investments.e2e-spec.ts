import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  type InvestmentAccountDetail,
  InvestmentMovementKind,
  type InvestmentsOverview,
  type Transaction,
  TransactionType,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IUsersService } from '../src/users/services/i.users.service.js';
import { monthStartFromToday } from './dates.js';

const PASSWORD = 'senha-de-teste-bem-longa';
const NUBANK = '019ab000-0000-7000-8000-000000000001';

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

/** Primeiro dia do mês `delta` meses a partir do atual, no fuso do servidor. */
const monthStart = monthStartFromToday;

describe('Investimentos (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  let token: string;
  let checking: string;
  let box: string;

  const as = (method: 'get' | 'post' | 'patch' | 'delete', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  const balanceOf = async (accountId: string): Promise<number> =>
    (await as('get', `/accounts/${accountId}`)).body.data.balanceCents;

  const detail = async (): Promise<InvestmentAccountDetail> =>
    (await as('get', `/investments/${box}`)).body.data;

  // Dois meses atrás: abre as contas; mês passado: aporte, resgate e retrato.
  const opening = monthStart(-2);
  const lastMonth = monthStart(-1);
  const day = (n: number) => `${lastMonth.slice(0, 8)}${String(n).padStart(2, '0')}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-investments-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E investimentos ${suffix}`, email, password: PASSWORD }, null);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;

    const account = async (type: AccountType, openingBalanceCents: number) =>
      (
        await as('post', '/accounts').send({
          ownerId: user.id,
          institutionId: NUBANK,
          type,
          nickname: `${type} ${suffix}`,
          openingBalanceCents,
          openingBalanceDate: opening,
        })
      ).body.data.id as string;
    checking = await account(AccountType.CHECKING, 500_000);
    box = await account(AccountType.INVESTMENT, 100_000);
  });

  afterAll(async () => {
    await app.close();
  });

  it('aporte e resgate são transferências entre a conta corrente e a caixinha', async () => {
    const deposit = await as('post', `/investments/${box}/movements`).send({
      kind: InvestmentMovementKind.DEPOSIT,
      movementDate: day(10),
      grossCents: 50_000,
      counterpartAccountId: checking,
    });
    expect(deposit.status).toBe(201);
    expect(deposit.body.data).toMatchObject({ netCents: 50_000, counterpartAccountId: checking });

    const withdrawal = await as('post', `/investments/${box}/movements`).send({
      kind: InvestmentMovementKind.WITHDRAWAL,
      movementDate: day(20),
      grossCents: 30_000,
      incomeTaxCents: 1_000,
      iofCents: 200,
      counterpartAccountId: checking,
    });
    expect(withdrawal.status).toBe(201);
    expect(withdrawal.body.data.netCents).toBe(28_800);

    expect(await balanceOf(checking)).toBe(500_000 - 50_000 + 28_800);
    // Sem retrato: saldo inicial + aporte − resgate bruto.
    expect(await balanceOf(box)).toBe(100_000 + 50_000 - 30_000);

    const legs: Transaction[] = (
      await as('get', `/transactions?accountId=${checking}&referenceMonth=${lastMonth}&limit=50`)
    ).body.data.items;
    expect(legs.map((leg) => [leg.type, leg.amountCents]).sort()).toEqual([
      [TransactionType.INVESTMENT_DEPOSIT, -50_000],
      [TransactionType.INVESTMENT_WITHDRAWAL, 28_800],
    ]);
  });

  it('a perna na conta corrente só muda por Investimentos', async () => {
    const legs: Transaction[] = (
      await as('get', `/transactions?accountId=${checking}&referenceMonth=${lastMonth}&limit=50`)
    ).body.data.items;
    const response = await as('delete', `/transactions/${legs[0]!.id}`).query({
      updatedAt: legs[0]!.updatedAt,
    });
    expect(response.status).toBe(400);
  });

  it('o retrato vira o saldo e o mês ganha rendimento', async () => {
    const saved = await as('post', `/investments/${box}/snapshots`).send({
      snapshotDate: day(25),
      balanceCents: 125_000,
    });
    expect(saved.status).toBe(201);
    // De novo no mesmo dia substitui.
    await as('post', `/investments/${box}/snapshots`).send({
      snapshotDate: day(25),
      balanceCents: 122_500,
    });

    const data = await detail();
    expect(data.snapshots).toHaveLength(1);
    expect(data.balance).toEqual({ accountId: box, balanceCents: 122_500, snapshotDate: day(25) });

    const month = data.months.find((row) => row.referenceMonth === lastMonth)!;
    expect(month).toMatchObject({
      startCents: 100_000,
      endCents: 122_500,
      depositsCents: 50_000,
      withdrawalsCents: 30_000,
      incomeTaxCents: 1_000,
      iofCents: 200,
      // 122.500 − 100.000 − 50.000 + 30.000
      yieldCents: 2_500,
    });
    const first = data.months.find((row) => row.referenceMonth === opening)!;
    expect(first.yieldCents).toBeNull();

    const overview: InvestmentsOverview = (await as('get', '/investments')).body.data;
    expect(overview.balances).toContainEqual({
      accountId: box,
      balanceCents: 122_500,
      snapshotDate: day(25),
    });
  });

  it('excluir o resgate arquiva as pontas', async () => {
    const withdrawal = (await detail()).movements.find(
      (movement) => movement.kind === InvestmentMovementKind.WITHDRAWAL,
    )!;
    const response = await as('delete', `/investments/${box}/movements/${withdrawal.id}`);
    expect(response.status).toBe(204);
    expect(await balanceOf(checking)).toBe(500_000 - 50_000);
    expect((await detail()).movements).toHaveLength(1);
  });

  it('renomear a caixinha troca só o apelido e mantém saldo e movimentos', async () => {
    const before = (await as('get', `/accounts/${box}`)).body.data;
    const detailBefore = (await as('get', `/investments/${box}`)).body.data;
    const renamed = await as('patch', `/accounts/${box}`).send({
      nickname: `  Reserva ${suffix}  `,
      updatedAt: before.updatedAt,
    });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data).toMatchObject({
      id: box,
      nickname: `Reserva ${suffix}`,
      type: AccountType.INVESTMENT,
      ownerId: before.ownerId,
      openingBalanceCents: before.openingBalanceCents,
    });
    expect((await as('get', `/investments/${box}`)).body.data).toEqual(detailBefore);

    // A versão antiga não sobrescreve a nova.
    const stale = await as('patch', `/accounts/${box}`).send({
      nickname: 'Outro nome',
      updatedAt: before.updatedAt,
    });
    expect(stale.status).toBe(409);
  });

  it('valida o movimento e bloqueia a caixinha nos outros fluxos', async () => {
    const noAccount = await as('post', `/investments/${box}/movements`).send({
      kind: InvestmentMovementKind.DEPOSIT,
      movementDate: day(10),
      grossCents: 1_000,
    });
    expect(noAccount.status).toBe(400);

    const taxesTooHigh = await as('post', `/investments/${box}/movements`).send({
      kind: InvestmentMovementKind.WITHDRAWAL,
      movementDate: day(10),
      grossCents: 1_000,
      incomeTaxCents: 1_000,
      counterpartAccountId: checking,
    });
    expect(taxesTooHigh.status).toBe(400);

    const transfer = await as('post', '/transfers').send({
      fromAccountId: checking,
      toAccountId: box,
      amountCents: 1_000,
      transactionDate: day(10),
      referenceMonth: lastMonth,
      description: `Transferência ${suffix}`,
    });
    expect(transfer.status).toBe(400);

    const snapshotOnChecking = await as('post', `/investments/${checking}/snapshots`).send({
      snapshotDate: day(10),
      balanceCents: 1,
    });
    expect(snapshotOnChecking.status).toBe(400);
  });

  it('na caixinha arquivada, só dá para excluir movimentos e retratos', async () => {
    const created = await as('post', '/accounts').send({
      ownerId: null,
      institutionId: NUBANK,
      type: AccountType.INVESTMENT,
      nickname: `Arquivada ${suffix}`,
      openingBalanceCents: 0,
      openingBalanceDate: opening,
    });
    // Conta do casal não serve para caixinha? Usa o dono da conta corrente.
    const owner = (await as('get', `/accounts/${checking}`)).body.data.ownerId;
    const archivedBox =
      created.status === 201
        ? (created.body.data.id as string)
        : ((
            await as('post', '/accounts').send({
              ownerId: owner,
              institutionId: NUBANK,
              type: AccountType.INVESTMENT,
              nickname: `Arquivada ${suffix}`,
              openingBalanceCents: 0,
              openingBalanceDate: opening,
            })
          ).body.data.id as string);
    const checkingBefore = await balanceOf(checking);

    const deposit = await as('post', `/investments/${archivedBox}/movements`).send({
      kind: InvestmentMovementKind.DEPOSIT,
      movementDate: day(12),
      grossCents: 40_000,
      counterpartAccountId: checking,
    });
    expect(deposit.status).toBe(201);
    const snapshot = await as('post', `/investments/${archivedBox}/snapshots`).send({
      snapshotDate: day(26),
      balanceCents: 40_500,
    });
    expect(snapshot.status).toBe(201);
    expect(await balanceOf(checking)).toBe(checkingBefore - 40_000);

    const current = (await as('get', `/accounts/${archivedBox}`)).body.data;
    const archived = await as('patch', `/accounts/${archivedBox}`).send({
      archived: true,
      updatedAt: current.updatedAt,
    });
    expect(archived.status).toBe(200);

    // Lançar continua bloqueado.
    const newDeposit = await as('post', `/investments/${archivedBox}/movements`).send({
      kind: InvestmentMovementKind.DEPOSIT,
      movementDate: day(13),
      grossCents: 1_000,
      counterpartAccountId: checking,
    });
    expect(newDeposit.status).toBe(422);
    const newSnapshot = await as('post', `/investments/${archivedBox}/snapshots`).send({
      snapshotDate: day(27),
      balanceCents: 1,
    });
    expect(newSnapshot.status).toBe(422);

    // Excluir funciona: as duas pontas do aporte saem e o saldo da corrente volta.
    const data: InvestmentAccountDetail = (await as('get', `/investments/${archivedBox}`)).body
      .data;
    const removedMovement = await as(
      'delete',
      `/investments/${archivedBox}/movements/${data.movements[0]!.id}`,
    );
    expect(removedMovement.status).toBe(204);
    expect(await balanceOf(checking)).toBe(checkingBefore);
    const removedSnapshot = await as(
      'delete',
      `/investments/${archivedBox}/snapshots/${data.snapshots[0]!.id}`,
    );
    expect(removedSnapshot.status).toBe(204);
    const after: InvestmentAccountDetail = (await as('get', `/investments/${archivedBox}`)).body
      .data;
    expect(after.movements).toHaveLength(0);
    expect(after.snapshots).toHaveLength(0);
  });
});
