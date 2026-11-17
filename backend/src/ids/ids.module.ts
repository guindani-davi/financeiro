import { Global, Module } from '@nestjs/common';
import { IIdGenerator } from './i.id-generator.js';
import { UuidV7IdGenerator } from './implementations/uuid-v7.id-generator.js';

@Global()
@Module({
  providers: [{ provide: IIdGenerator, useClass: UuidV7IdGenerator }],
  exports: [IIdGenerator],
})
export class IdsModule {}
