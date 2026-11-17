import { Global, Module } from '@nestjs/common';
import { IClock } from './i.clock.js';
import { SystemClock } from './implementations/system.clock.js';

@Global()
@Module({
  providers: [{ provide: IClock, useClass: SystemClock }],
  exports: [IClock],
})
export class ClockModule {}
