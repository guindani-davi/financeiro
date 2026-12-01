import { randomUUID } from 'node:crypto';
import { CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE, ThemeMode } from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { IUsersService } from '../src/users/services/i.users.service.js';

const PASSWORD = 'senha-de-teste-bem-longa';

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

describe('Aparência (e2e)', () => {
  let app: NestExpressApplication;
  const tokens: Record<'me' | 'partner', string> = { me: '', partner: '' };

  const as = (who: 'me' | 'partner', method: 'get' | 'put') =>
    request(app.getHttpServer())
      [method]('/api/users/me/appearance')
      .set('Authorization', `Bearer ${tokens[who]}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    for (const who of ['me', 'partner'] as const) {
      const email = `e2e-appearance-${who}-${randomUUID()}@example.com`;
      await app.get(IUsersService).create({ name: who, email, password: PASSWORD }, null);
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
        .set('X-Forwarded-For', randomTestIp())
        .send({ email, password: PASSWORD });
      tokens[who] = login.body.data.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('começa no automático, com light e dark', async () => {
    const response = await as('me', 'get').expect(200);
    expect(response.body.data).toEqual({
      mode: ThemeMode.AUTO,
      lightTheme: 'light',
      darkTheme: 'dark',
      fixedTheme: 'light',
    });
  });

  it('salva e lê de volta, só para quem pediu', async () => {
    const chosen = {
      mode: ThemeMode.FIXED,
      lightTheme: 'nord',
      darkTheme: 'dracula',
      fixedTheme: 'coffee',
    };
    const saved = await as('me', 'put').send(chosen).expect(200);
    expect(saved.body.data).toEqual(chosen);
    expect((await as('me', 'get').expect(200)).body.data).toEqual(chosen);
    expect((await as('partner', 'get').expect(200)).body.data.mode).toBe(ThemeMode.AUTO);
  });

  it('recusa tema que não existe no DaisyUI', async () => {
    const response = await as('me', 'put')
      .send({ mode: ThemeMode.AUTO, lightTheme: 'verde', darkTheme: 'dark', fixedTheme: 'light' })
      .expect(400);
    expect(response.body.error).toBe('VALIDATION_FAILED');
  });
});
