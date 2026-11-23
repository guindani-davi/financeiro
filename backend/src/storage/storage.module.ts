import { Global, Module } from '@nestjs/common';
import { IStorageService } from './i.storage.service.js';
import { SupabaseStorageService } from './implementations/supabase.storage.service.js';

@Global()
@Module({
  providers: [{ provide: IStorageService, useClass: SupabaseStorageService }],
  exports: [IStorageService],
})
export class StorageModule {}
