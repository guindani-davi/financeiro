import { randomUUID } from 'node:crypto';
import {
  CategoryKind,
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

interface CategoryJson {
  id: string;
  kind: CategoryKind;
  name: string;
  updatedAt: string;
  archivedAt: string | null;
  subcategories: { id: string; name: string; isPrivate: boolean; updatedAt: string }[];
}

function randomTestIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

describe('Categorias (e2e, Supabase local)', () => {
  let app: NestExpressApplication;
  let token: string;
  const suffix = randomUUID().slice(0, 6);

  const authed = (method: 'get' | 'post' | 'patch' | 'put', path: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  async function tree(): Promise<CategoryJson[]> {
    const response = await authed('get', '/categories');
    expect(response.status).toBe(200);
    return response.body.data;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();

    const email = `e2e-${randomUUID()}@example.com`;
    await app.get(IUsersService).create({ name: 'E2E', email, password: PASSWORD }, null);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE)
      .set('X-Forwarded-For', randomTestIp())
      .send({ email, password: PASSWORD });
    token = login.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('devolve as duas árvores da carga inicial, com a mesada privada', async () => {
    const categories = await tree();
    const allowance = categories.find((category) => category.name === 'Mesada');
    expect(allowance?.kind).toBe(CategoryKind.EXPENSE);
    expect(allowance?.subcategories.map((sub) => [sub.name, sub.isPrivate])).toEqual([
      ['Mesada básica', true],
      ['Mesada extra', true],
    ]);
    expect(categories.some((category) => category.name === 'Salário')).toBe(true);
  });

  it('cria categoria e subcategoria no fim da lista e recusa nome repetido', async () => {
    const created = await authed('post', '/categories').send({
      kind: CategoryKind.EXPENSE,
      name: `Viagem ${suffix}`,
    });
    expect(created.status).toBe(201);
    const category: CategoryJson = created.body.data;

    const sub = await authed('post', `/categories/${category.id}/subcategories`).send({
      name: 'Hospedagem',
      isPrivate: false,
      isEssential: false,
    });
    expect(sub.status).toBe(201);

    const duplicate = await authed('post', `/categories/${category.id}/subcategories`).send({
      name: 'hospedagem',
      isPrivate: false,
      isEssential: false,
    });
    expect(duplicate.status).toBe(409);

    const expenses = (await tree()).filter((item) => item.kind === CategoryKind.EXPENSE);
    expect(expenses.at(-1)?.id).toBe(category.id);
  });

  it('arquiva a categoria e bloqueia subcategoria nova nela', async () => {
    const created = await authed('post', '/categories').send({
      kind: CategoryKind.INCOME,
      name: `Prêmios ${suffix}`,
    });
    const archived = await authed('patch', `/categories/${created.body.data.id}`).send({
      archived: true,
      updatedAt: created.body.data.updatedAt,
    });
    expect(archived.status).toBe(200);
    expect(archived.body.data.archivedAt).not.toBeNull();

    const sub = await authed('post', `/categories/${created.body.data.id}/subcategories`).send({
      name: 'Sorteio',
      isPrivate: false,
      isEssential: false,
    });
    expect(sub.status).toBe(422);
    expect(sub.body.error).toBe(DomainExceptionCode.CATEGORY_ARCHIVED);
  });

  it('edita a subcategoria com optimistic locking', async () => {
    const category = (
      await authed('post', '/categories').send({
        kind: CategoryKind.EXPENSE,
        name: `Lazer ${suffix}`,
      })
    ).body.data as CategoryJson;
    const sub = (
      await authed('post', `/categories/${category.id}/subcategories`).send({
        name: 'Cinema',
        isPrivate: false,
        isEssential: false,
      })
    ).body.data;

    const updated = await authed('patch', `/subcategories/${sub.id}`).send({
      isEssential: true,
      updatedAt: sub.updatedAt,
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.isEssential).toBe(true);

    const stale = await authed('patch', `/subcategories/${sub.id}`).send({
      name: 'Teatro',
      updatedAt: sub.updatedAt,
    });
    expect(stale.status).toBe(409);
  });

  it('reordena as subcategorias de uma categoria', async () => {
    const category = (
      await authed('post', '/categories').send({
        kind: CategoryKind.EXPENSE,
        name: `Casa ${suffix}`,
      })
    ).body.data as CategoryJson;
    const ids: string[] = [];
    for (const name of ['A', 'B', 'C']) {
      const sub = await authed('post', `/categories/${category.id}/subcategories`).send({
        name,
        isPrivate: false,
        isEssential: false,
      });
      ids.push(sub.body.data.id);
    }

    const reordered = await authed('put', `/categories/${category.id}/subcategories/order`).send({
      ids: [ids[2], ids[0], ids[1]],
    });
    expect(reordered.status).toBe(200);
    expect(reordered.body.data.subcategories.map((sub: { name: string }) => sub.name)).toEqual([
      'C',
      'A',
      'B',
    ]);
  });
});
