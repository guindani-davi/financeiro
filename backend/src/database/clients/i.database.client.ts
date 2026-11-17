import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types.js';

/** Acesso ao Postgres do Supabase (Data API) com a chave secreta. Só os repositórios usam. */
export abstract class IDatabaseClient {
  public abstract get client(): SupabaseClient<Database>;
}
