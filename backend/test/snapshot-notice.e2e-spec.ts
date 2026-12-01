import { randomUUID } from 'node:crypto';
import {
  AccountType,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  NotificationType,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { IClock } from '../src/clock/i.clock.js';
import { configureApp } from '../src/configure-app.js';
import { IDatabaseClient } from '../src/database/clients/i.database.client.js';
import { IEmailService } from '../src/email/i.email.service.js';
import { FakeEmailService } from '../src/testing/fakes.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

const PASSWORD = 'senha-de-teste-bem-longa';
const NUBANK = '019ab000-0000-7000-8000-000000000001';
/** Último dia de um mês, ao meio-dia em São Paulo. */
const LAST_DAY = new Date('2026-11-30T15:00:00Z');

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

class FixedClock extends IClock {
  public now(): Date {
    return new Date(LAST_DAY);
  }
}

describe('Aviso de retrato da caixinha (e2e)', () => {
  let app: NestExpressApplication;
  const suffix = randomUUID().slice(0, 8);
  let token: string;
  let box: string;
  let userId: string;

  const as = (method: 'get' | 'post', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);
  const runJob = () =>
    request(app.getHttpServer())
      .get('/api/jobs/daily-planning')
      .set('Authorization', `Bearer ${process.env['CRON_SECRET']}`);
  // Direto no banco: a central lista só os 50 mais recentes, e o banco de teste tem muitos
  // avisos de contas do casal deixados por outros testes.
  const mine = async () => {
    const { data, error } = await app
      .get(IDatabaseClient)
      .client.from('notifications')
      .select('title, body, link, resolved_at')
      .eq('user_id', userId)
      .eq('type', NotificationType.INVESTMENT_SNAPSHOT_MISSING);
    if (error) throw error;
    return data.map((row) => ({
      title: row.title,
      body: row.body,
      link: row.link,
      resolvedAt: row.resolved_at,
    }));
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IClock)
      .useValue(new FixedClock())
      .overrideProvider(IEmailService)
      .useValue(new FakeEmailService())
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-snapshot-${randomUUID()}@example.com`;
    const user = await app
      .get(IUsersService)
      .create({ name: `E2E retrato ${suffix}`, email, password: PASSWORD }, null);
    userId = user.id;
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;

    box = (
      await as('post', '/accounts').send({
        ownerId: user.id,
        institutionId: NUBANK,
        type: AccountType.INVESTMENT,
        nickname: `Caixinha ${suffix}`,
        openingBalanceCents: 100_000,
        openingBalanceDate: '2026-11-01',
      })
    ).body.data.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it(
    'no último dia do mês avisa a caixinha sem retrato; o retrato resolve',
    { timeout: 60_000 },
    async () => {
      expect((await runJob()).status).toBe(200);
      const notices = await mine();
      expect(notices).toEqual([
        expect.objectContaining({
          title: `Registre o saldo da Caixinha ${suffix}`,
          body: 'Sem o retrato de 11/2026, o mês fica sem rendimento.',
          link: `/wealth/investments/${box}`,
          resolvedAt: null,
        }),
      ]);

      await runJob();
      expect(await mine()).toHaveLength(1);

      const saved = await as('post', `/investments/${box}/snapshots`).send({
        snapshotDate: '2026-11-30',
        balanceCents: 100_500,
      });
      expect(saved.status).toBe(201);
      await runJob();
      expect((await mine())[0]!.resolvedAt).not.toBeNull();
    },
  );
});
