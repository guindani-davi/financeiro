import { Injectable } from '@nestjs/common';
import { v7 as uuidv7 } from 'uuid';
import { IIdGenerator } from '../i.id-generator.js';

@Injectable()
export class UuidV7IdGenerator extends IIdGenerator {
  public generate(): string {
    return uuidv7();
  }
}
