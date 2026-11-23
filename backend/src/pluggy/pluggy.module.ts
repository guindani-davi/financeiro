import { Global, Module } from '@nestjs/common';
import { IPluggyClient } from './i.pluggy.client.js';
import { PluggyHttpClient } from './implementations/pluggy.http-client.js';

@Global()
@Module({
  providers: [{ provide: IPluggyClient, useClass: PluggyHttpClient }],
  exports: [IPluggyClient],
})
export class PluggyModule {}
