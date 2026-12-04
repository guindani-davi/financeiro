import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CategoryKind,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  type Commitment,
  CommitmentAmountType,
  type CommitmentOccurrence,
  DomainExceptionCode,
  OccurrenceDisplayStatus,
  OccurrenceStatus,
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

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

interface CategoryJson {
  name: string;
  subcategories: { id: string; name: string }[];
}

describe('Compromissos e ocorrências (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  const users: Record<'ana' | 'bia', { id: string; token: string }> = {
    ana: { id: '', token: '' },
    bia: { id: '', token: '' },
  };
  const sub: Record<string, string> = {};
  let accountId: string;
  let light: Commitment;

  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'patch', path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${users[who].token}`);

  const fields = (overrides: Record<string, unknown> = {}) => ({
    name: `Luz ${suffix}`,
    kind: CategoryKind.EXPENSE,
    subcategoryId: sub['Moradia/Luz'],
    dueDay: 31,
    amountType: CommitmentAmountType.FIXED,
    payerId: null,
    defaultAccountId: null,
    paymentMethod: null,
    isEssential: true,
    reminderDaysBefore: 3,
    startMonth: '2026-10-01',
    amountCents: 15_000,
    ...overrides,
  });

  const occurrenceOf = async (
    who: 'ana' | 'bia',
    commitmentId: string,
    month: string,
  ): Promise<CommitmentOccurrence> => {
    const response = await as(who, 'get', `/commitment-occurrences?referenceMonth=${month}`);
    expect(response.status).toBe(200);
    const found = (response.body.data as CommitmentOccurrence[]).find(
      (item) => item.commitmentId === commitmentId,
    );
    expect(found).toBeDefined();
    return found!;
  };

  const expense = (date: string, cents: number, subcategoryId = sub['Moradia/Luz']!) =>
    as('ana', 'post', '/transactions').send({
      accountId,
      type: TransactionType.EXPENSE,
      transactionDate: date,
      referenceMonth: `${date.slice(0, 7)}-01`,
      amountCents: cents,
      description: `Conta ${suffix}`,
      items: [{ subcategoryId, amountCents: cents }],
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-commitments-${who}-${randomUUID()}@example.com`;
      const user = await app
        .get(IUsersService)
        .create({ name: `E2E ${who} ${suffix}`, email, password: PASSWORD }, null);
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      users[who] = { id: user.id, token: login.body.data.accessToken };
    }

    const account = await as('ana', 'post', '/accounts').send({
      ownerId: users.ana.id,
      institutionId: ITAU,
      type: AccountType.CHECKING,
      nickname: `Conta ${suffix}`,
      openingBalanceCents: 100_000,
      openingBalanceDate: '2026-09-01',
    });
    accountId = account.body.data.id;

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

  it('cadastra o compromisso; recusa subcategoria privada e valor faltando', async () => {
    const privateOne = await as('ana', 'post', '/commitments').send(
      fields({ name: `Mesada ${suffix}`, subcategoryId: sub['Mesada/Mesada básica'] }),
    );
    expect(privateOne.status).toBe(422);
    expect(privateOne.body.error).toBe(DomainExceptionCode.COMMITMENT_SUBCATEGORY_INVALID);

    const noAmount = await as('ana', 'post', '/commitments').send(
      fields({ name: `Sem valor ${suffix}`, amountCents: null }),
    );
    expect(noAmount.status).toBe(400);

    const created = await as('ana', 'post', '/commitments').send(fields());
    expect(created.status).toBe(201);
    light = created.body.data;
    expect(light.amounts).toEqual([{ validFrom: '2026-10-01', amountCents: 15_000 }]);

    const listed = await as('bia', 'get', '/commitments');
    expect((listed.body.data as Commitment[]).some((item) => item.id === light.id)).toBe(true);
  });

  it('gera a ocorrência ao abrir o mês, com vencimento no último dia e atrasada calculada', async () => {
    const october = await occurrenceOf('bia', light.id, '2026-10-01');
    expect(october).toMatchObject({
      dueDate: '2026-10-31',
      expectedAmountCents: 15_000,
      status: OccurrenceStatus.EXPECTED,
      displayStatus: OccurrenceDisplayStatus.OVERDUE,
      transaction: null,
    });
  });

  it('liga o pagamento (qualquer um dos dois) e recusa o que não serve', async () => {
    const october = await occurrenceOf('bia', light.id, '2026-10-01');
    const paid = (await expense('2026-10-30', 15_400)).body.data;
    const income = (
      await as('ana', 'post', '/transactions').send({
        accountId,
        type: TransactionType.INCOME,
        transactionDate: '2026-10-30',
        referenceMonth: '2026-10-01',
        amountCents: 15_000,
        description: `Entrada ${suffix}`,
        items: [{ subcategoryId: sub['Outras receitas/Outros'], amountCents: 15_000 }],
      })
    ).body.data;

    const candidates = await as('bia', 'get', `/commitment-occurrences/${october.id}/candidates`);
    expect(candidates.status).toBe(200);
    const candidateIds = (candidates.body.data as { id: string }[]).map((item) => item.id);
    expect(candidateIds).toContain(paid.id);
    expect(candidateIds).not.toContain(income.id);

    const wrong = await as('bia', 'post', `/commitment-occurrences/${october.id}/settle`).send({
      transactionId: income.id,
      updatedAt: october.updatedAt,
    });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error).toBe(DomainExceptionCode.OCCURRENCE_TRANSACTION_INVALID);

    const settled = await as('bia', 'post', `/commitment-occurrences/${october.id}/settle`).send({
      transactionId: paid.id,
      updatedAt: october.updatedAt,
    });
    expect(settled.status).toBe(200);
    expect(settled.body.data).toMatchObject({
      status: OccurrenceStatus.SETTLED,
      displayStatus: OccurrenceDisplayStatus.SETTLED,
      transaction: { id: paid.id, amountCents: -15_400 },
    });

    const stale = await as('ana', 'post', `/commitment-occurrences/${october.id}/reopen`).send({
      updatedAt: october.updatedAt,
    });
    expect(stale.status).toBe(409);

    // A mesma transação não paga duas ocorrências.
    const november = await occurrenceOf('ana', light.id, '2026-11-01');
    const twice = await as('ana', 'post', `/commitment-occurrences/${november.id}/settle`).send({
      transactionId: paid.id,
      updatedAt: november.updatedAt,
    });
    expect(twice.status).toBe(422);
  });

  it('pula e desfaz', async () => {
    const november = await occurrenceOf('ana', light.id, '2026-11-01');
    const skipped = await as('ana', 'post', `/commitment-occurrences/${november.id}/skip`).send({
      notes: 'Isento neste mês',
      updatedAt: november.updatedAt,
    });
    expect(skipped.status).toBe(200);
    expect(skipped.body.data).toMatchObject({
      status: OccurrenceStatus.SKIPPED,
      notes: 'Isento neste mês',
    });

    const reopened = await as('ana', 'post', `/commitment-occurrences/${november.id}/reopen`).send({
      updatedAt: skipped.body.data.updatedAt,
    });
    expect(reopened.status).toBe(200);
    expect(reopened.body.data).toMatchObject({ status: OccurrenceStatus.EXPECTED, notes: null });
  });

  it('valor novo vale a partir do mês escolhido (G16)', async () => {
    const current = (await as('ana', 'get', '/commitments')).body.data.find(
      (item: Commitment) => item.id === light.id,
    ) as Commitment;
    const { amounts: _amounts, archived: _archived, id: _id, kind: _kind, ...rest } = current;
    const updated = await as('bia', 'patch', `/commitments/${light.id}`).send({
      ...rest,
      startMonth: undefined,
      newAmount: { validFrom: '2026-12-01', amountCents: 18_000 },
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.amounts).toHaveLength(2);

    expect((await occurrenceOf('ana', light.id, '2026-11-01')).expectedAmountCents).toBe(15_000);
    expect((await occurrenceOf('ana', light.id, '2026-12-01')).expectedAmountCents).toBe(18_000);
  });

  it('valor informado no mês (monthly_input) e volta ao calculado', async () => {
    const created = await as('ana', 'post', '/commitments').send(
      fields({
        name: `Apartamento ${suffix}`,
        subcategoryId: sub['Moradia/Parcela do apartamento'],
        dueDay: 10,
        amountType: CommitmentAmountType.MONTHLY_INPUT,
        amountCents: null,
      }),
    );
    expect(created.status).toBe(201);
    const october = await occurrenceOf('ana', created.body.data.id, '2026-10-01');
    expect(october.expectedAmountCents).toBeNull();

    const informed = await as('bia', 'patch', `/commitment-occurrences/${october.id}`).send({
      expectedAmountCents: 250_000,
      notes: null,
      updatedAt: october.updatedAt,
    });
    expect(informed.status).toBe(200);
    expect(informed.body.data).toMatchObject({
      expectedAmountCents: 250_000,
      isAmountManual: true,
    });

    const cleared = await as('bia', 'patch', `/commitment-occurrences/${october.id}`).send({
      expectedAmountCents: null,
      notes: null,
      updatedAt: informed.body.data.updatedAt,
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data).toMatchObject({ expectedAmountCents: null, isAmountManual: false });
  });

  it('arquivar pula as ocorrências futuras ainda previstas', async () => {
    const created = (
      await as('ana', 'post', '/commitments').send(
        fields({ name: `Streaming ${suffix}`, subcategoryId: sub['Outras/Streaming'], dueDay: 5 }),
      )
    ).body.data as Commitment;
    await occurrenceOf('ana', created.id, '2027-01-01');

    const { amounts: _amounts, archived: _archived, id: _id, kind: _kind, ...rest } = created;
    const archived = await as('ana', 'patch', `/commitments/${created.id}`).send({
      ...rest,
      startMonth: undefined,
      newAmount: null,
      archived: true,
    });
    expect(archived.status).toBe(200);
    expect(archived.body.data.archived).toBe(true);

    const january = await as('ana', 'get', '/commitment-occurrences?referenceMonth=2027-01-01');
    const occurrence = (january.body.data as CommitmentOccurrence[]).find(
      (item) => item.commitmentId === created.id,
    );
    expect(occurrence?.status).toBe(OccurrenceStatus.SKIPPED);
  });

  it('desarquivar devolve só o que o arquivamento pulou', async () => {
    const created = (
      await as('ana', 'post', '/commitments').send(
        fields({ name: `Academia ${suffix}`, subcategoryId: sub['Outras/Streaming'], dueDay: 5 }),
      )
    ).body.data as Commitment;
    const january = await occurrenceOf('ana', created.id, '2027-01-01');
    const february = await occurrenceOf('ana', created.id, '2027-02-01');
    // Fevereiro pulado à mão antes de arquivar: continua pulado depois.
    const skipped = await as('ana', 'post', `/commitment-occurrences/${february.id}/skip`).send({
      notes: null,
      updatedAt: february.updatedAt,
    });
    expect(skipped.status).toBe(200);

    const { amounts: _amounts, archived: _archived, id: _id, kind: _kind, ...rest } = created;
    const setArchived = async (archived: boolean, updatedAt: string) => {
      const response = await as('ana', 'patch', `/commitments/${created.id}`).send({
        ...rest,
        startMonth: undefined,
        newAmount: null,
        archived,
        updatedAt,
      });
      expect(response.status).toBe(200);
      return response.body.data as Commitment;
    };
    const statusOf = async (id: string, month: string) => {
      const occurrence = await occurrenceOf('ana', created.id, month);
      expect(occurrence.id).toBe(id);
      return occurrence.status;
    };

    // Duas voltas seguidas: cada desarquivar desfaz o arquivamento anterior.
    let current = created;
    for (let round = 0; round < 2; round += 1) {
      current = await setArchived(true, current.updatedAt);
      expect(await statusOf(january.id, '2027-01-01')).toBe(OccurrenceStatus.SKIPPED);
      current = await setArchived(false, current.updatedAt);
      expect(await statusOf(january.id, '2027-01-01')).toBe(OccurrenceStatus.EXPECTED);
      expect(await statusOf(february.id, '2027-02-01')).toBe(OccurrenceStatus.SKIPPED);
    }
  });

  it('sugere o lançamento da subcategoria; ignorar vale só para quem ignorou', async () => {
    const december = await occurrenceOf('ana', light.id, '2026-12-01');
    const paid = (await expense('2026-12-28', 17_500)).body.data;
    const forOccurrence = async (who: 'ana' | 'bia') =>
      (
        (await as(who, 'get', '/commitment-occurrences/suggestions')).body.data as {
          occurrence: CommitmentOccurrence;
          transaction: { id: string };
        }[]
      ).filter((item) => item.occurrence.id === december.id);

    expect((await forOccurrence('bia')).map((item) => item.transaction.id)).toContain(paid.id);

    const dismissed = await as('bia', 'post', '/commitment-occurrences/suggestions/dismiss').send({
      occurrenceId: december.id,
      transactionId: paid.id,
    });
    expect(dismissed.status).toBe(204);
    expect((await forOccurrence('bia')).map((item) => item.transaction.id)).not.toContain(paid.id);
    expect((await forOccurrence('ana')).map((item) => item.transaction.id)).toContain(paid.id);

    const again = await as('bia', 'post', '/commitment-occurrences/suggestions/dismiss').send({
      occurrenceId: december.id,
      transactionId: paid.id,
    });
    expect(again.status).toBe(409);

    // Aceitar é ligar.
    const accepted = await as('ana', 'post', `/commitment-occurrences/${december.id}/settle`).send({
      transactionId: paid.id,
      updatedAt: december.updatedAt,
    });
    expect(accepted.status).toBe(200);
    expect(await forOccurrence('ana')).toEqual([]);
  });

  it('compra no cartão paga a conta do mês da fatura (competência), não a da data', async () => {
    const insurance = sub['Transporte/Seguro do carro']!;
    const card = await as('ana', 'post', '/accounts').send({
      ownerId: users.ana.id,
      institutionId: ITAU,
      type: AccountType.CREDIT_CARD,
      nickname: `Cartão ${suffix}`,
      openingBalanceCents: 0,
      openingBalanceDate: '2026-09-01',
      closingDay: 1,
      dueDay: 8,
    });
    expect(card.status).toBe(201);
    const created = await as('ana', 'post', '/commitments').send(
      fields({
        name: `Seguro ${suffix}`,
        subcategoryId: insurance,
        dueDay: 5,
        startMonth: '2026-12-01',
        amountCents: 30_139,
      }),
    );
    expect(created.status).toBe(201);
    const commitmentId = (created.body.data as Commitment).id;

    // Fecha dia 1: a compra de 01/12 cai na fatura de janeiro.
    const onCard = await as('ana', 'post', '/transactions').send({
      accountId: card.body.data.id,
      type: TransactionType.EXPENSE,
      transactionDate: '2026-12-01',
      referenceMonth: '2027-01-01',
      amountCents: 30_139,
      description: `Seguro no cartão ${suffix}`,
      items: [{ subcategoryId: insurance, amountCents: 30_139 }],
    });
    expect(onCard.status).toBe(201);
    // Na conta corrente, vale a data perto do vencimento.
    const onChecking = (await expense('2026-12-04', 30_139, insurance)).body.data;

    const december = await occurrenceOf('ana', commitmentId, '2026-12-01');
    const january = await occurrenceOf('ana', commitmentId, '2027-01-01');
    const candidateIds = async (occurrenceId: string) =>
      (
        (await as('ana', 'get', `/commitment-occurrences/${occurrenceId}/candidates`)).body
          .data as { id: string }[]
      ).map((item) => item.id);

    expect(await candidateIds(december.id)).not.toContain(onCard.body.data.id);
    expect(await candidateIds(december.id)).toContain(onChecking.id);
    expect(await candidateIds(january.id)).toContain(onCard.body.data.id);
    expect(await candidateIds(january.id)).not.toContain(onChecking.id);

    const suggested = (
      (await as('ana', 'get', '/commitment-occurrences/suggestions')).body.data as {
        occurrence: CommitmentOccurrence;
        transaction: { id: string };
      }[]
    ).filter(
      (item) =>
        item.transaction.id === onCard.body.data.id &&
        item.occurrence.commitmentId === commitmentId,
    );
    expect(suggested.map((item) => item.occurrence.id)).toEqual([january.id]);
  });

  it('o job diário exige o CRON_SECRET', async () => {
    expect((await request(app.getHttpServer()).get('/api/jobs/daily-planning')).status).toBe(401);
    const response = await request(app.getHttpServer())
      .get('/api/jobs/daily-planning')
      .set('Authorization', `Bearer ${process.env['CRON_SECRET']}`);
    expect(response.status).toBe(200);
    expect(typeof response.body.data.occurrencesCreated).toBe('number');
  });
});
