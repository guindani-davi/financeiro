import { randomUUID } from 'node:crypto';
import { CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE, DomainExceptionCode } from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IEmailService } from '../src/email/i.email.service.js';
import { FakeEmailService } from '../src/testing/fakes.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

const PASSWORD = 'senha-de-teste-bem-longa';

/** IP fictício por execução: o limite por IP não acumula entre execuções dos testes. */
function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

function refreshCookieOf(response: request.Response): string | undefined {
  const cookies = ([] as string[]).concat(response.headers['set-cookie'] ?? []);
  return cookies.find((cookie) => cookie.startsWith('refresh_token='));
}

describe('Autenticação (e2e, Supabase local)', () => {
  let app: NestExpressApplication;
  let emails: FakeEmailService;
  let email: string;
  const clientIp = randomTestIp();

  const api = () => request(app.getHttpServer());
  const auth = (path: string, ip = clientIp) =>
    api()
      .post(`/api/auth/${path}`)
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', ip);

  beforeAll(async () => {
    emails = new FakeEmailService();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IEmailService)
      .useValue(emails)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    email = `e2e-${randomUUID()}@example.com`;
    await app.get(IUsersService).create({ name: 'E2E', email, password: PASSWORD }, null);
  });

  afterAll(async () => {
    await app.close();
  });

  it('exige o cabeçalho X-Requested-With (CSRF)', async () => {
    const response = await api().post('/api/auth/login').send({ email, password: PASSWORD });
    expect(response.status).toBe(403);
    expect(response.body.error).toBe(DomainExceptionCode.FORBIDDEN);
  });

  it('recusa senha errada', async () => {
    const response = await auth('login').send({ email, password: 'senha-errada-qualquer' });
    expect(response.status).toBe(401);
    expect(response.body.error).toBe(DomainExceptionCode.INVALID_CREDENTIALS);
  });

  it('login devolve o access token no corpo e o refresh token só no cookie', async () => {
    const response = await auth('login').send({ email: email.toUpperCase(), password: PASSWORD });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ user: { email, name: 'E2E' } });
    expect(typeof response.body.data.accessToken).toBe('string');
    expect(JSON.stringify(response.body)).not.toContain('refreshToken');

    const cookie = refreshCookieOf(response) ?? '';
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/auth/);
  });

  it('rotas protegidas exigem access token', async () => {
    await api().get('/api/users/me').expect(401);

    const login = await auth('login').send({ email, password: PASSWORD });
    const me = await api()
      .get('/api/users/me')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`)
      .expect(200);
    expect(me.body.data).toMatchObject({ email });
    expect(me.body.data).not.toHaveProperty('hashedPassword');
  });

  it('refresh gira o token e o reuso do antigo derruba todas as sessões', async () => {
    const login = await auth('login').send({ email, password: PASSWORD });
    const original = refreshCookieOf(login)?.split(';')[0] ?? '';

    const refreshed = await auth('refresh').set('Cookie', original).expect(200);
    const rotated = refreshCookieOf(refreshed)?.split(';')[0] ?? '';
    expect(rotated).not.toBe(original);
    expect(typeof refreshed.body.data.accessToken).toBe('string');

    // O novo já foi usado: o antigo apresentado de novo é reuso, mesmo logo depois.
    const next = await auth('refresh').set('Cookie', rotated).expect(200);
    const latest = refreshCookieOf(next)?.split(';')[0] ?? '';

    const reuse = await auth('refresh').set('Cookie', original);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error).toBe(DomainExceptionCode.INVALID_REFRESH_TOKEN);
    expect(refreshCookieOf(reuse)).toMatch(/Expires=Thu, 01 Jan 1970/);

    await auth('refresh').set('Cookie', latest).expect(401);
  });

  it('resposta de renovação perdida: o cookie antigo vale logo depois, se o novo não foi usado', async () => {
    const login = await auth('login').send({ email, password: PASSWORD });
    const original = refreshCookieOf(login)?.split(';')[0] ?? '';

    await auth('refresh').set('Cookie', original).expect(200); // resposta "perdida"
    const retried = await auth('refresh').set('Cookie', original).expect(200);
    const current = refreshCookieOf(retried)?.split(';')[0] ?? '';

    await auth('refresh').set('Cookie', current).expect(200);
  });

  it('logout revoga a sessão e apaga o cookie', async () => {
    const login = await auth('login').send({ email, password: PASSWORD });
    const cookie = refreshCookieOf(login)?.split(';')[0] ?? '';

    const logout = await auth('logout').set('Cookie', cookie).expect(204);
    expect(refreshCookieOf(logout)).toMatch(/Expires=Thu, 01 Jan 1970/);
    await auth('refresh').set('Cookie', cookie).expect(401);
  });

  it('redefinição de senha: mesma resposta para qualquer e-mail, troca a senha e derruba sessões', async () => {
    await auth('password-reset/start').send({ email: 'ninguem@example.com' }).expect(204);
    expect(emails.sent).toHaveLength(0);

    const login = await auth('login').send({ email, password: PASSWORD });
    const cookie = refreshCookieOf(login)?.split(';')[0] ?? '';

    await auth('password-reset/start').send({ email }).expect(204);
    const token = decodeURIComponent(emails.sent.at(-1)?.resetUrl.split('#token=')[1] ?? '');

    await auth('password-reset/complete').send({ token, newPassword: 'curta' }).expect(400);
    await auth('password-reset/complete')
      .send({ token, newPassword: 'nova-senha-de-teste-longa' })
      .expect(204);

    await auth('refresh').set('Cookie', cookie).expect(401);
    await auth('login').send({ email, password: PASSWORD }).expect(401);
    await auth('login').send({ email, password: 'nova-senha-de-teste-longa' }).expect(200);
    await auth('password-reset/complete')
      .send({ token, newPassword: 'mais-uma-senha-longa' })
      .expect(400);
  });

  it('bloqueia o e-mail após 5 falhas seguidas', async () => {
    const target = `bloqueio-${randomUUID()}@example.com`;
    const ip = randomTestIp();
    for (let attempt = 0; attempt < 5; attempt++) {
      await auth('login', ip).send({ email: target, password: 'errada-errada' }).expect(401);
    }
    const blocked = await auth('login', ip).send({ email: target, password: 'errada-errada' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe(
      'Muitas tentativas de login. Aguarde alguns minutos e tente de novo.',
    );
  });

  it('envia cabeçalhos de segurança (Helmet)', async () => {
    const response = await api().get('/api/health');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['strict-transport-security']).toBeDefined();
  });
});
