import { randomUUID } from 'node:crypto';
import {
  AccountType,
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
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');

type Who = 'ana' | 'bia';

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

describe('Comprovantes (e2e, Supabase local)', () => {
  let app: NestExpressApplication;
  const tokens: Record<Who, string> = { ana: '', bia: '' };
  let plainTransaction: string;
  let mixedTransaction: string;
  const suffix = randomUUID().slice(0, 6);

  const as = (who: Who, method: 'get' | 'post' | 'delete', path: string) =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${tokens[who]}`);

  const upload = (who: Who, transactionId: string, content: Buffer, name = 'nota.pdf') =>
    as(who, 'post', `/transactions/${transactionId}/attachments`).attach('file', content, name);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    let anaId = '';
    for (const who of ['ana', 'bia'] as const) {
      const email = `e2e-${who}-${randomUUID()}@example.com`;
      const user = await app
        .get(IUsersService)
        .create({ name: `${who} ${suffix}`, email, password: PASSWORD }, null);
      if (who === 'ana') anaId = user.id;
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      tokens[who] = login.body.data.accessToken;
    }

    const account = await as('ana', 'post', '/accounts').send({
      ownerId: anaId,
      institutionId: ITAU,
      type: AccountType.CHECKING,
      nickname: `Conta anexos ${suffix}`,
      openingBalanceCents: 0,
      openingBalanceDate: '2026-11-01',
    });
    const categories: { name: string; subcategories: { id: string; name: string }[] }[] = (
      await as('ana', 'get', '/categories')
    ).body.data;
    const sub = (category: string, name: string) =>
      categories
        .find((item) => item.name === category)!
        .subcategories.find((item) => item.name === name)!.id;

    const create = async (items: [string, number][]) =>
      (
        await as('ana', 'post', '/transactions').send({
          accountId: account.body.data.id,
          type: TransactionType.EXPENSE,
          transactionDate: '2026-11-10',
          referenceMonth: '2026-11-01',
          amountCents: items.reduce((sum, [, cents]) => sum + cents, 0),
          description: 'Compra',
          items: items.map(([subcategoryId, amountCents]) => ({ subcategoryId, amountCents })),
        })
      ).body.data.id as string;

    plainTransaction = await create([[sub('Alimentação', 'Mercado'), 5_000]]);
    mixedTransaction = await create([
      [sub('Alimentação', 'Mercado'), 5_000],
      [sub('Mesada', 'Mesada básica'), 2_000],
    ]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('envia, lista e baixa por URL assinada', async () => {
    const created = await upload('ana', plainTransaction, PDF, '../../nota fiscal.pdf');
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      fileName: 'nota fiscal.pdf',
      mimeType: 'application/pdf',
      sizeBytes: PDF.length,
    });
    expect(JSON.stringify(created.body)).not.toContain('storage');

    const listed = await as('bia', 'get', `/transactions/${plainTransaction}/attachments`);
    expect(listed.body.data).toHaveLength(1);

    const download = await as('bia', 'get', `/attachments/${created.body.data.id}/download-url`);
    expect(download.status).toBe(200);
    const file = await fetch(download.body.data.url);
    expect(file.status).toBe(200);
    expect(Buffer.from(await file.arrayBuffer()).equals(PDF)).toBe(true);
  });

  it('comprovante de transação com mesada some para o outro usuário', async () => {
    const created = await upload('ana', mixedTransaction, PDF);
    expect(created.status).toBe(201);

    const asBia = await as('bia', 'get', `/transactions/${mixedTransaction}/attachments`);
    expect(asBia.body.data).toEqual([]);
    const download = await as('bia', 'get', `/attachments/${created.body.data.id}/download-url`);
    expect(download.status).toBe(404);

    const asAna = await as('ana', 'get', `/transactions/${mixedTransaction}/attachments`);
    expect(asAna.body.data).toHaveLength(1);
  });

  it('só quem pode editar a transação anexa (G1)', async () => {
    const response = await upload('bia', plainTransaction, PDF);
    expect(response.status).toBe(403);
    expect(response.body.error).toBe(DomainExceptionCode.TRANSACTION_WRITE_FORBIDDEN);
  });

  it('confere o tipo pelo conteúdo e o tamanho', async () => {
    const html = await upload('ana', plainTransaction, Buffer.from('<html></html>'), 'nota.pdf');
    expect(html.status).toBe(422);
    expect(html.body.error).toBe(DomainExceptionCode.ATTACHMENT_TYPE_NOT_ALLOWED);

    const big = Buffer.concat([PDF, Buffer.alloc(4 * 1024 * 1024)]);
    const tooLarge = await upload('ana', plainTransaction, big);
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body.error).toBe(DomainExceptionCode.ATTACHMENT_TOO_LARGE);
  });

  it('excluir arquiva: some da lista e do download', async () => {
    const created = (await upload('ana', plainTransaction, PDF)).body.data;
    const removed = await as(
      'ana',
      'delete',
      `/attachments/${created.id}?updatedAt=${encodeURIComponent(created.updatedAt)}`,
    );
    expect(removed.status).toBe(204);
    expect((await as('ana', 'get', `/attachments/${created.id}/download-url`)).status).toBe(404);
  });
});
