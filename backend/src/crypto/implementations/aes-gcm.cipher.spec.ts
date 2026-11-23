import { randomBytes } from 'node:crypto';
import { DomainExceptionCode } from '@financeiro/shared';
import type { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../common/config/environment-variables.js';
import { AesGcmCipher } from './aes-gcm.cipher.js';

function cipherWith(key: string | undefined): AesGcmCipher {
  const config = { get: () => key } as unknown as ConfigService<EnvironmentVariables, true>;
  return new AesGcmCipher(config);
}

describe('AesGcmCipher', () => {
  const key = randomBytes(32).toString('base64');

  it('cifra e decifra, com IV novo a cada vez', () => {
    const cipher = cipherWith(key);
    const first = cipher.encrypt('pluggy_sk_segredo');
    const second = cipher.encrypt('pluggy_sk_segredo');
    expect(first).toMatch(/^v1:[\w-]+:[\w-]+:[\w-]+$/);
    expect(first).not.toBe(second);
    expect(first).not.toContain('segredo');
    expect(cipher.decrypt(first)).toBe('pluggy_sk_segredo');
  });

  it('não decifra com outra chave nem valor adulterado', () => {
    const encrypted = cipherWith(key).encrypt('segredo');
    expect(() => cipherWith(randomBytes(32).toString('base64')).decrypt(encrypted)).toThrow();
    const parts = encrypted.split(':');
    parts[3] = `${parts[3]!.slice(0, -2)}AA`;
    expect(() => cipherWith(key).decrypt(parts.join(':'))).toThrow();
  });

  it('sem ENCRYPTION_KEY, avisa com erro de configuração', () => {
    try {
      cipherWith(undefined).encrypt('x');
      throw new Error('deveria ter falhado');
    } catch (error) {
      expect((error as { code?: string }).code).toBe(DomainExceptionCode.ENCRYPTION_NOT_CONFIGURED);
    }
  });
});
