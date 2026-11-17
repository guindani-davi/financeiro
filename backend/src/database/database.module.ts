import { Global, Module } from '@nestjs/common';
import { IDatabaseClient } from './clients/i.database.client.js';
import { SupabaseDatabaseClient } from './clients/implementations/supabase.database.client.js';

@Global()
@Module({
  providers: [{ provide: IDatabaseClient, useClass: SupabaseDatabaseClient }],
  exports: [IDatabaseClient],
})
export class DatabaseModule {}
