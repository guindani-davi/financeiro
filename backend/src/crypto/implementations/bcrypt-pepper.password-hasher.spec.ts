import type { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../common/config/environment-variables.js';
import { BcryptPepperPasswordHasher } from './bcrypt-pepper.password-hasher.js';

function createHasher(pepper: string): BcryptPepperPasswordHasher {
  const values = { PASSWORD_PEPPER: pepper, BCRYPT_COST: 4 } as const;
  const config = {
    getOrThrow: (key: keyof typeof values) => values[key],
  } as unknown as ConfigService<EnvironmentVariables, true>;
  return new BcryptPepperPasswordHasher(config);
}

describe('BcryptPepperPasswordHasher', () => {
  const hasher = createHasher('pepper-de-teste-com-mais-de-32-caracteres');

  it('aceita a senha correta e recusa a errada', async () => {
    const hashed = await hasher.hash('uma senha bem comprida');
    expect(hashed).toMatch(/^\$2[aby]\$04\$/);
    await expect(hasher.compare('uma senha bem comprida', hashed)).resolves.toBe(true);
    await expect(hasher.compare('outra senha qualquer!', hashed)).resolves.toBe(false);
  });

  it('depende do pepper: o mesmo hash não vale com outro pepper', async () => {
    const hashed = await hasher.hash('uma senha bem comprida');
    const other = createHasher('outro-pepper-tambem-com-32-caracteres!!');
    await expect(other.compare('uma senha bem comprida', hashed)).resolves.toBe(false);
  });

  it('distingue senhas longas que só diferem depois do byte 72', async () => {
    const base = 'a'.repeat(80);
    const hashed = await hasher.hash(`${base}1`);
    await expect(hasher.compare(`${base}2`, hashed)).resolves.toBe(false);
  });

  it('aceita o hash que o seed local gera com o pgcrypto', async () => {
    // Gerado pelo supabase/seed.sql: crypt(base64(hmac(senha, pepper, 'sha256')), gen_salt('bf', 4)).
    const seedHash = '$2a$04$fM3U2yKN/WRyAmhCyY0bG.pVJlc6l0qtWc9C3ys0miPxyGna3BBdG';
    const devHasher = createHasher('pepper-de-desenvolvimento-local-nao-usar-em-producao');
    await expect(devHasher.compare('senha-local-123', seedHash)).resolves.toBe(true);
    await expect(hasher.compare('senha-local-123', seedHash)).resolves.toBe(false);
  });

  it('simula uma verificação sem lançar erro', async () => {
    await expect(hasher.simulateCompare('qualquer coisa')).resolves.toBeUndefined();
  });
});
