import { Injectable } from '@nestjs/common';
import { IClock } from '../../clock/i.clock.js';
import { ICipher } from '../../crypto/i.cipher.js';
import { PluggyCredentialsMissingException } from '../../pluggy/exceptions/pluggy-credentials-missing/pluggy-credentials-missing.exception.js';
import { IPluggyClient } from '../../pluggy/i.pluggy.client.js';
import { IOpenFinanceRepository } from '../repositories/i.open-finance.repository.js';

/** A apiKey do Pluggy vale 2 h; reusamos por menos tempo, com folga. */
const API_KEY_TTL_MS = 90 * 60 * 1000;

/**
 * apiKey do Pluggy de cada usuário, em cache na memória da instância. O secret é decifrado só
 * na hora de autenticar e não fica guardado.
 */
@Injectable()
export class PluggyApiKeys {
  private readonly keys = new Map<string, { key: string; expiresAt: number }>();
  private readonly repository: IOpenFinanceRepository;
  private readonly pluggy: IPluggyClient;
  private readonly cipher: ICipher;
  private readonly clock: IClock;

  public constructor(
    repository: IOpenFinanceRepository,
    pluggy: IPluggyClient,
    cipher: ICipher,
    clock: IClock,
  ) {
    this.repository = repository;
    this.pluggy = pluggy;
    this.cipher = cipher;
    this.clock = clock;
  }

  public async forUser(userId: string): Promise<string> {
    const cached = this.keys.get(userId);
    if (cached && cached.expiresAt > this.clock.now().getTime()) {
      return cached.key;
    }
    const credentials = await this.repository.findCredentials(userId);
    if (!credentials) {
      throw new PluggyCredentialsMissingException();
    }
    const key = await this.pluggy.authenticate(
      credentials.clientId,
      this.cipher.decrypt(credentials.encryptedClientSecret),
    );
    this.remember(userId, key);
    return key;
  }

  public remember(userId: string, key: string): void {
    this.keys.set(userId, { key, expiresAt: this.clock.now().getTime() + API_KEY_TTL_MS });
  }
}
