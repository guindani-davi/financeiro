import { createHmac } from 'node:crypto';
import type { PlainPassword } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcrypt';
import type { EnvironmentVariables } from '../../common/config/environment-variables.js';
import { IPasswordHasher } from '../i.password-hasher.js';

/**
 * bcrypt sobre HMAC-SHA256(pepper, senha).
 * O HMAC aplica o pepper (que fica fora do banco) e entrega sempre 44 caracteres,
 * evitando o corte silencioso do bcrypt em 72 bytes.
 */
@Injectable()
export class BcryptPepperPasswordHasher extends IPasswordHasher {
  private readonly pepper: string;
  private readonly cost: number;
  private dummyHash: Promise<string> | null = null;

  public constructor(config: ConfigService<EnvironmentVariables, true>) {
    super();
    this.pepper = config.getOrThrow('PASSWORD_PEPPER', { infer: true });
    this.cost = config.getOrThrow('BCRYPT_COST', { infer: true });
  }

  public hash(password: PlainPassword): Promise<string> {
    return bcrypt.hash(this.pepperize(password), this.cost);
  }

  public compare(password: PlainPassword, hashedPassword: string): Promise<boolean> {
    return bcrypt.compare(this.pepperize(password), hashedPassword);
  }

  public async simulateCompare(password: PlainPassword): Promise<void> {
    this.dummyHash ??= this.hash('senha-ficticia-para-tempo-constante');
    await bcrypt.compare(this.pepperize(password), await this.dummyHash);
  }

  private pepperize(password: PlainPassword): string {
    return createHmac('sha256', this.pepper).update(password, 'utf8').digest('base64');
  }
}
