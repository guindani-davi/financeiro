import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ITokenHasher } from '../i.token-hasher.js';

@Injectable()
export class Sha256TokenHasher extends ITokenHasher {
  public generate(): string {
    return randomBytes(32).toString('base64url');
  }

  public hash(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
}
