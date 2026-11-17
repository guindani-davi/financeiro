import { Injectable } from '@nestjs/common';
import { IClock } from '../i.clock.js';

@Injectable()
export class SystemClock extends IClock {
  public now(): Date {
    return new Date();
  }
}
