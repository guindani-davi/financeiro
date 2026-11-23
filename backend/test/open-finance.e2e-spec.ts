import { randomUUID } from 'node:crypto';
import {
  AccountSource,
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  ConnectionStatus,
  DomainExceptionCode,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IOpenFinanceRepository } from '../src/open-finance/repositories/i.open-finance.repository.js';
import { IPluggyClient } from '../src/pluggy/i.pluggy.client.js';
import { FAKE_PLUGGY_SECRET, FakePluggyClient } from '../src/testing/fake-pluggy.client.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

const PASSWORD = 'senha-de-teste-bem-longa';
const NUBANK = '019ab000-0000-7000-8000-000000000001';

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

describe('Open Finance: credenciais e conexões (e2e, Pluggy falso)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  const itemId = `item-${randomUUID()}`;
  const users: Record<'ana' | 'bia', { id: string; token: string }> = {
    ana: { id: '', token: '' },
    bia: { id: '', token: '' },
  };

  const api = () => request(app.getHttpServer());
  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'patch' | 'put', path: string) =>
    api()[method](`/api${path}`).set('Authorization', `Bearer ${users[who].token}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IPluggyClient)
      .useValue(new FakePluggyClient())
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-of-${who}-${randomUUID()}@example.com`;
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
  });

  afterAll(async () => {
    await app.close();
  });

  it('exige autenticação', async () => {
    expect((await api().get('/api/open-finance/credentials')).status).toBe(401);
  });

  it('sem credenciais, não conecta', async () => {
    const status = await as('ana', 'get', '/open-finance/credentials');
    expect(status.body.data).toEqual({ configured: false, clientId: null, updatedAt: null });

    const created = await as('ana', 'post', '/open-finance/connections').send({
      externalItemId: itemId,
      institutionId: NUBANK,
    });
    expect(created.status).toBe(422);
    expect(created.body.error).toBe(DomainExceptionCode.PLUGGY_CREDENTIALS_MISSING);
  });

  it('recusa credenciais que o Pluggy não aceita e grava as boas cifradas', async () => {
    const bad = await as('ana', 'put', '/open-finance/credentials').send({
      clientId: 'client-ana',
      clientSecret: 'errado',
    });
    expect(bad.status).toBe(422);
    expect(bad.body.error).toBe(DomainExceptionCode.PLUGGY_CREDENTIALS_INVALID);

    const good = await as('ana', 'put', '/open-finance/credentials').send({
      clientId: ' client-ana ',
      clientSecret: FAKE_PLUGGY_SECRET,
    });
    expect(good.status).toBe(200);
    expect(good.body.data).toEqual({
      configured: true,
      clientId: 'client-ana',
      updatedAt: expect.any(String),
    });
    expect(JSON.stringify(good.body)).not.toContain(FAKE_PLUGGY_SECRET);

    const stored = await app.get(IOpenFinanceRepository).findCredentials(users.ana.id);
    expect(stored?.encryptedClientSecret).toMatch(/^v1:/);
    expect(stored?.encryptedClientSecret).not.toContain(FAKE_PLUGGY_SECRET);

    // Trocar as credenciais substitui as anteriores.
    const replaced = await as('ana', 'put', '/open-finance/credentials').send({
      clientId: 'client-ana-2',
      clientSecret: FAKE_PLUGGY_SECRET,
    });
    expect(replaced.body.data.clientId).toBe('client-ana-2');
  });

  describe('com uma conexão', () => {
    let connectionId: string;
    let connectionUpdatedAt: string;
    let checkingId: string;

    beforeAll(async () => {
      const unknown = await as('ana', 'post', '/open-finance/connections').send({
        externalItemId: 'nao-existe',
        institutionId: NUBANK,
      });
      expect(unknown.status).toBe(422);
      expect(unknown.body.error).toBe(DomainExceptionCode.PLUGGY_ITEM_NOT_FOUND);

      const created = await as('ana', 'post', '/open-finance/connections').send({
        externalItemId: itemId,
        institutionId: NUBANK,
      });
      expect(created.status).toBe(201);
      connectionId = created.body.data.id;
      connectionUpdatedAt = created.body.data.updatedAt;

      const checking = await as('ana', 'post', '/accounts').send({
        ownerId: users.ana.id,
        institutionId: NUBANK,
        type: AccountType.CHECKING,
        nickname: `Nubank ${suffix}`,
        openingBalanceCents: 0,
        openingBalanceDate: '2026-11-01',
      });
      checkingId = checking.body.data.id;
    });

    it('lista a conexão só para a dona e recusa o mesmo item de novo', async () => {
      const mine = await as('ana', 'get', '/open-finance/connections');
      expect(mine.body.data).toEqual([
        expect.objectContaining({
          id: connectionId,
          externalItemId: itemId,
          institutionId: NUBANK,
          status: ConnectionStatus.ACTIVE,
          consentExpiresAt: '2027-11-01T00:00:00+00:00',
        }),
      ]);
      expect(mine.body.data[0]).not.toHaveProperty('webhookToken');

      const others = await as('bia', 'get', '/open-finance/connections');
      expect(others.body.data).toEqual([]);

      const forbidden = await as(
        'bia',
        'get',
        `/open-finance/connections/${connectionId}/provider-accounts`,
      );
      expect(forbidden.status).toBe(404);

      const duplicate = await as('ana', 'post', '/open-finance/connections').send({
        externalItemId: itemId,
        institutionId: NUBANK,
      });
      expect(duplicate.status).toBe(409);
    });

    it('lista as contas do banco no sinal do app', async () => {
      const response = await as(
        'ana',
        'get',
        `/open-finance/connections/${connectionId}/provider-accounts`,
      );
      expect(response.status).toBe(200);
      expect(response.body.data).toEqual([
        {
          externalId: `${itemId}-bank`,
          suggestedType: AccountType.CHECKING,
          name: 'Conta Corrente',
          numberSuffix: '3456',
          balanceCents: 123_456,
          linkedAccountId: null,
        },
        {
          externalId: `${itemId}-card`,
          suggestedType: AccountType.CREDIT_CARD,
          name: 'Cartão Platinum',
          numberSuffix: '5555',
          balanceCents: -78_910,
          linkedAccountId: null,
        },
      ]);
    });

    it('recusa vínculos inválidos sem gravar nada', async () => {
      const biaAccount = await as('bia', 'post', '/accounts').send({
        ownerId: users.bia.id,
        institutionId: NUBANK,
        type: AccountType.CHECKING,
        nickname: `Conta da Bia ${suffix}`,
        openingBalanceCents: 0,
        openingBalanceDate: '2026-11-01',
      });
      const path = `/open-finance/connections/${connectionId}/links`;
      const cases = [
        // Tipo diferente: cartão do banco numa conta corrente.
        [{ externalId: `${itemId}-card`, accountId: checkingId }],
        // Conta de outra pessoa.
        [{ externalId: `${itemId}-bank`, accountId: biaAccount.body.data.id }],
        // Conta do banco que não existe.
        [{ externalId: 'outra', accountId: checkingId }],
        // Duas contas do banco na mesma conta do app.
        [
          { externalId: `${itemId}-bank`, accountId: checkingId },
          { externalId: `${itemId}-bank`, createNickname: 'Duplicada' },
        ],
      ];
      for (const links of cases) {
        const response = await as('ana', 'put', path).send({ links });
        expect(response.status).toBe(422);
        expect(response.body.error).toBe(DomainExceptionCode.ACCOUNT_LINK_INVALID);
      }
      const unchanged = await as(
        'ana',
        'get',
        `/open-finance/connections/${connectionId}/provider-accounts`,
      );
      expect(
        unchanged.body.data.every((a: { linkedAccountId: unknown }) => a.linkedAccountId === null),
      ).toBe(true);
    });

    it('vincula uma conta existente e cria o cartão', async () => {
      const response = await as(
        'ana',
        'put',
        `/open-finance/connections/${connectionId}/links`,
      ).send({
        links: [
          { externalId: `${itemId}-bank`, accountId: checkingId },
          { externalId: `${itemId}-card`, createNickname: `  Cartão Nubank ${suffix}  ` },
        ],
      });
      expect(response.status).toBe(200);
      const [bank, card] = response.body.data;
      expect(bank.linkedAccountId).toBe(checkingId);
      expect(card.linkedAccountId).toEqual(expect.any(String));

      const accounts = await as('ana', 'get', '/accounts');
      const created = accounts.body.data.find((a: { id: string }) => a.id === card.linkedAccountId);
      expect(created).toMatchObject({
        ownerId: users.ana.id,
        institutionId: NUBANK,
        type: AccountType.CREDIT_CARD,
        nickname: `Cartão Nubank ${suffix}`,
        openingBalanceCents: -78_910,
        source: AccountSource.OPEN_FINANCE,
        connectionId,
      });
      const linked = accounts.body.data.find((a: { id: string }) => a.id === checkingId);
      expect(linked).toMatchObject({ source: AccountSource.OPEN_FINANCE, connectionId });

      // Salvar de novo o mesmo estado não muda nada; tirar o vínculo desliga.
      const again = await as('ana', 'put', `/open-finance/connections/${connectionId}/links`).send({
        links: [
          { externalId: `${itemId}-bank`, accountId: checkingId },
          { externalId: `${itemId}-card`, accountId: card.linkedAccountId },
        ],
      });
      expect(again.body.data.map((a: { linkedAccountId: string }) => a.linkedAccountId)).toEqual([
        checkingId,
        card.linkedAccountId,
      ]);

      const unlinked = await as(
        'ana',
        'put',
        `/open-finance/connections/${connectionId}/links`,
      ).send({
        links: [{ externalId: `${itemId}-card`, accountId: card.linkedAccountId }],
      });
      expect(unlinked.body.data[0].linkedAccountId).toBeNull();
      const after = await as('ana', 'get', `/accounts/${checkingId}`);
      expect(after.body.data).toMatchObject({ source: AccountSource.MANUAL, connectionId: null });
    });

    it('desconectar volta as contas para manuais', async () => {
      const current = await as('ana', 'get', '/open-finance/connections');
      connectionUpdatedAt = current.body.data[0].updatedAt;

      const stale = await as('ana', 'patch', `/open-finance/connections/${connectionId}`).send({
        archived: true,
        updatedAt: '2020-01-01T00:00:00.000Z',
      });
      expect(stale.status).toBe(409);

      const archived = await as('ana', 'patch', `/open-finance/connections/${connectionId}`).send({
        archived: true,
        updatedAt: connectionUpdatedAt,
      });
      expect(archived.status).toBe(200);

      const accounts = await as('ana', 'get', '/accounts');
      const mine = accounts.body.data.filter(
        (a: { ownerId: string }) => a.ownerId === users.ana.id,
      );
      expect(mine.every((a: { source: string }) => a.source === AccountSource.MANUAL)).toBe(true);
      expect((await as('ana', 'get', '/open-finance/connections')).body.data).toEqual([]);
    });
  });
});
