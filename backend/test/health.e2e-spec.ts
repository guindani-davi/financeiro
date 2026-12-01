import { DomainExceptionCode } from '@financeiro/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { IClock } from '../src/clock/i.clock.js';
import { configureApp } from '../src/configure-app.js';

class FixedClock extends IClock {
  public now(): Date {
    return new Date('2026-11-16T12:00:00.000Z');
  }
}

describe('API (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(IClock)
      .useClass(FixedClock)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health responde no envelope padrão', async () => {
    const response = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(response.body).toEqual({
      data: { status: 'ok' },
      timestamp: '2026-11-16T12:00:00.000Z',
    });
  });

  it('nenhuma resposta da API fica em cache (no-store)', async () => {
    const ok = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(ok.headers['cache-control']).toBe('no-store');
    const missing = await request(app.getHttpServer()).get('/api/nao-existe').expect(404);
    expect(missing.headers['cache-control']).toBe('no-store');
  });

  it('rota inexistente devolve o erro padrão em português', async () => {
    const response = await request(app.getHttpServer()).get('/api/nao-existe').expect(404);
    expect(response.body).toEqual({
      error: DomainExceptionCode.ROUTE_NOT_FOUND,
      message: 'Rota não encontrada.',
      timestamp: '2026-11-16T12:00:00.000Z',
    });
  });

  it('não expõe o cabeçalho x-powered-by', async () => {
    const response = await request(app.getHttpServer()).get('/api/health');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
