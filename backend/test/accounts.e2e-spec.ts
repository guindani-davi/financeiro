import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  DomainExceptionCode,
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

describe('Instituições e contas (e2e, Supabase local)', () => {
  let app: NestExpressApplication;
  let token: string;
  let userId: string;
  const suffix = randomUUID().slice(0, 8);

  const api = () => request(app.getHttpServer());
  const authed = (method: 'get' | 'post' | 'patch', path: string) =>
    api()[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E ${suffix}`, email, password: PASSWORD }, null);
    userId = user.id;

    const login = await api()
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('exige autenticação', async () => {
    const response = await api().get('/api/accounts');
    expect(response.status).toBe(401);
  });

  it('lista os usuários ativos sem dados sensíveis', async () => {
    const response = await authed('get', '/users');
    expect(response.status).toBe(200);
    const me = response.body.data.find((user: { id: string }) => user.id === userId);
    expect(me).toEqual({ id: userId, name: `E2E ${suffix}`, email: expect.any(String) });
  });

  it('lista as instituições da carga inicial', async () => {
    const response = await authed('get', '/institutions');
    expect(response.status).toBe(200);
    const names = response.body.data.map((institution: { name: string }) => institution.name);
    expect(names).toEqual(expect.arrayContaining(['Nubank', 'Itaú', 'Caju', 'Caixa']));
  });

  it('cria, renomeia e arquiva uma instituição', async () => {
    const created = await authed('post', '/institutions').send({ name: `  Banco ${suffix}  ` });
    expect(created.status).toBe(201);
    expect(created.body.data.name).toBe(`Banco ${suffix}`);

    const renamed = await authed('patch', `/institutions/${created.body.data.id}`).send({
      name: `Banco ${suffix} S.A.`,
      updatedAt: created.body.data.updatedAt,
    });
    expect(renamed.status).toBe(200);

    const archived = await authed('patch', `/institutions/${created.body.data.id}`).send({
      archived: true,
      updatedAt: renamed.body.data.updatedAt,
    });
    expect(archived.body.data.archivedAt).not.toBeNull();

    const account = await authed('post', '/accounts').send({
      ownerId: userId,
      institutionId: created.body.data.id,
      type: AccountType.CHECKING,
      nickname: `Conta ${suffix}`,
      openingBalanceCents: 0,
      openingBalanceDate: '2026-11-01',
    });
    expect(account.status).toBe(422);
    expect(account.body.error).toBe(DomainExceptionCode.INSTITUTION_ARCHIVED);
  });

  it('cria conta, mostra o saldo e recusa apelido repetido do mesmo dono', async () => {
    const body = {
      ownerId: userId,
      institutionId: ITAU,
      type: AccountType.CHECKING,
      nickname: `Conta Itaú ${suffix}`,
      openingBalanceCents: 150_000,
      openingBalanceDate: '2026-11-01',
    };
    const created = await authed('post', '/accounts').send(body);
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      ownerId: userId,
      nickname: body.nickname,
      balanceCents: 150_000,
      archivedAt: null,
    });

    const duplicate = await authed('post', '/accounts').send({
      ...body,
      nickname: body.nickname.toUpperCase(),
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toBe(DomainExceptionCode.ENTITY_ALREADY_EXISTS);

    const fetched = await authed('get', `/accounts/${created.body.data.id}`);
    expect(fetched.body.data.balanceCents).toBe(150_000);
  });

  it('valida o corpo: data, tipo e campos extras', async () => {
    const response = await authed('post', '/accounts').send({
      ownerId: null,
      institutionId: ITAU,
      type: 'poupanca',
      nickname: 'x',
      openingBalanceCents: 1.5,
      openingBalanceDate: '01/11/2026',
      extra: true,
    });
    expect(response.status).toBe(400);
    expect(response.body.error).toBe(DomainExceptionCode.VALIDATION_FAILED);
  });

  it('edita com optimistic locking: updatedAt antigo dá 409', async () => {
    const created = await authed('post', '/accounts').send({
      ownerId: null,
      institutionId: ITAU,
      type: AccountType.FINANCING,
      nickname: `Financiamento ${suffix}`,
      openingBalanceCents: -30_000_000,
      openingBalanceDate: '2026-11-01',
    });
    expect(created.status).toBe(201);

    const first = await authed('patch', `/accounts/${created.body.data.id}`).send({
      nickname: `Apartamento ${suffix}`,
      updatedAt: created.body.data.updatedAt,
    });
    expect(first.status).toBe(200);
    expect(first.body.data.nickname).toBe(`Apartamento ${suffix}`);

    const stale = await authed('patch', `/accounts/${created.body.data.id}`).send({
      nickname: `Outro ${suffix}`,
      updatedAt: created.body.data.updatedAt,
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toBe(DomainExceptionCode.CONCURRENT_MODIFICATION);
  });
});
