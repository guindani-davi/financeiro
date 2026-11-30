import { randomUUID } from 'node:crypto';
import {
  type AppNotification,
  CategoryKind,
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  type CommitmentOccurrence,
  CommitmentAmountType,
  type NotificationList,
  type NotificationPreference,
  NotificationType,
} from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IEmailService } from '../src/email/i.email.service.js';
import { FakeEmailService } from '../src/testing/fakes.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

const PASSWORD = 'senha-de-teste-bem-longa';

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

/** Hoje + n dias, em São Paulo (`AAAA-MM-DD`). */
function inDays(days: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  );
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

interface CategoryJson {
  name: string;
  subcategories: { id: string; name: string }[];
}

describe('Avisos (e2e)', () => {
  let app: NestExpressApplication;
  const emails = new FakeEmailService();
  const suffix = randomUUID().slice(0, 8);
  const users: Record<'ana' | 'bia', { id: string; token: string }> = {
    ana: { id: '', token: '' },
    bia: { id: '', token: '' },
  };
  let commitmentName: string;

  const as = (who: 'ana' | 'bia', method: 'get' | 'post' | 'put', path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${users[who].token}`);
  const runJob = () =>
    request(app.getHttpServer())
      .get('/api/jobs/daily-planning')
      .set('Authorization', `Bearer ${process.env['CRON_SECRET']}`);
  const mine = async (who: 'ana' | 'bia'): Promise<AppNotification[]> =>
    ((await as(who, 'get', '/notifications')).body.data as NotificationList).items.filter((item) =>
      item.title.includes(commitmentName),
    );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IEmailService)
      .useValue(emails)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-notifications-${who}-${randomUUID()}@example.com`;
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

    const categories: CategoryJson[] = (await as('ana', 'get', '/categories')).body.data;
    const light = categories
      .find((item) => item.name === 'Moradia')!
      .subcategories.find((item) => item.name === 'Luz')!;

    // Vence daqui a 2 dias; a Ana é a responsável.
    const due = inDays(2);
    commitmentName = `Luz ${suffix}`;
    const created = await as('ana', 'post', '/commitments').send({
      name: commitmentName,
      kind: CategoryKind.EXPENSE,
      subcategoryId: light.id,
      dueDay: Number(due.slice(8, 10)),
      amountType: CommitmentAmountType.FIXED,
      payerId: users.ana.id,
      defaultAccountId: null,
      paymentMethod: null,
      isEssential: true,
      reminderDaysBefore: 3,
      startMonth: `${due.slice(0, 7)}-01`,
      amountCents: 20_000,
    });
    expect(created.status).toBe(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it(
    'o job gera o aviso para a responsável e manda o e-mail-resumo, uma vez só',
    { timeout: 30_000 },
    async () => {
      const first = await runJob();
      expect(first.status).toBe(200);
      expect(first.body.data.notificationsCreated).toBeGreaterThanOrEqual(1);

      const forAna = await mine('ana');
      expect(forAna).toHaveLength(1);
      expect(forAna[0]).toMatchObject({
        type: NotificationType.COMMITMENT_DUE_SOON,
        title: `${commitmentName} vence em 2 dias (${inDays(2).slice(8, 10)}/${inDays(2).slice(5, 7)})`,
        link: '/planning/commitments',
        readAt: null,
      });
      expect(await mine('bia')).toHaveLength(0);

      const digest = emails.digests.find((item) => item.to.id === users.ana.id);
      expect(digest?.items.map((item) => item.title)).toContain(forAna[0]!.title);

      await runJob();
      expect(await mine('ana')).toHaveLength(1);
      expect(emails.digests.filter((item) => item.to.id === users.ana.id)).toHaveLength(1);
    },
  );

  it(
    'marcar como lido e o aviso se resolve quando a conta sai de prevista',
    { timeout: 30_000 },
    async () => {
      const [notification] = await mine('ana');
      const before = ((await as('ana', 'get', '/notifications')).body.data as NotificationList)
        .unreadCount;
      expect((await as('ana', 'post', `/notifications/${notification!.id}/read`)).status).toBe(204);
      const after = ((await as('ana', 'get', '/notifications')).body.data as NotificationList)
        .unreadCount;
      expect(before - after).toBe(1);

      const month = `${inDays(2).slice(0, 7)}-01`;
      const occurrence = (
        (await as('ana', 'get', `/commitment-occurrences?referenceMonth=${month}`)).body
          .data as CommitmentOccurrence[]
      ).find((item) => item.name === commitmentName)!;
      await as('ana', 'post', `/commitment-occurrences/${occurrence.id}/skip`).send({
        notes: null,
        updatedAt: occurrence.updatedAt,
      });
      await runJob();
      expect((await mine('ana'))[0]!.resolvedAt).not.toBeNull();
    },
  );

  it('preferências de e-mail: padrão por tipo e por pessoa', async () => {
    const defaults = (await as('bia', 'get', '/notifications/preferences')).body
      .data as NotificationPreference[];
    expect(defaults).toContainEqual({ type: NotificationType.CARD_BILL_DUE_SOON, email: true });
    expect(defaults).toContainEqual({ type: NotificationType.COMMITMENT_OVERDUE, email: true });

    const saved = await as('bia', 'put', '/notifications/preferences').send({
      preferences: [{ type: NotificationType.COMMITMENT_OVERDUE, email: false }],
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toContainEqual({
      type: NotificationType.COMMITMENT_OVERDUE,
      email: false,
    });
    const ana = (await as('ana', 'get', '/notifications/preferences')).body
      .data as NotificationPreference[];
    expect(ana).toContainEqual({ type: NotificationType.COMMITMENT_OVERDUE, email: true });
  });
});
