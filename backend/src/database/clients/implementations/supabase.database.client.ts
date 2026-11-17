import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EnvironmentVariables } from '../../../common/config/environment-variables.js';
import type { Database } from '../../types.js';
import { IDatabaseClient } from '../i.database.client.js';

@Injectable()
export class SupabaseDatabaseClient extends IDatabaseClient {
  private readonly supabase: SupabaseClient<Database>;

  public constructor(config: ConfigService<EnvironmentVariables, true>) {
    super();
    this.supabase = createClient<Database>(
      config.getOrThrow('SUPABASE_URL', { infer: true }),
      config.getOrThrow('SUPABASE_SECRET_KEY', { infer: true }),
      { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
    );
  }

  public get client(): SupabaseClient<Database> {
    return this.supabase;
  }
}
