import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../common/config/environment-variables.js';
import { EncryptionNotConfiguredException } from '../exceptions/encryption-not-configured/encryption-not-configured.exception.js';
import { ICipher } from '../i.cipher.js';

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;

/**
 * AES-256-GCM com a chave de 32 bytes de `ENCRYPTION_KEY` (base64). O GCM autentica: um valor
 * adulterado ou cifrado com outra chave não decifra. O prefixo de versão permite trocar a
 * chave no futuro.
 */
@Injectable()
export class AesGcmCipher extends ICipher {
  private readonly key: Buffer | null;

  public constructor(config: ConfigService<EnvironmentVariables, true>) {
    super();
    const encoded = config.get('ENCRYPTION_KEY', { infer: true });
    this.key = encoded ? Buffer.from(encoded, 'base64') : null;
  }

  public encrypt(plaintext: string): string {
    const key = this.requireKey();
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return [VERSION, iv, cipher.getAuthTag(), encrypted]
      .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
      .join(':');
  }

  public decrypt(encrypted: string): string {
    const key = this.requireKey();
    const [version, iv, tag, data] = encrypted.split(':');
    if (version !== VERSION || !iv || !tag || data === undefined) {
      throw new Error('Formato de valor cifrado desconhecido.');
    }
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  private requireKey(): Buffer {
    if (!this.key) {
      throw new EncryptionNotConfiguredException();
    }
    return this.key;
  }
}
