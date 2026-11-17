// Cliente do Supabase com a chave secreta, para os scripts de backup e restauração.
// Valida a chave antes de usar e, se ela estiver errada, explica o motivo sem expor o valor.
import { createClient } from '@supabase/supabase-js';

function describeKey(key) {
  const prefix = key.startsWith('sb_secret_')
    ? 'sb_secret_'
    : key.startsWith('sb_publishable_')
      ? 'sb_publishable_ (chave PÚBLICA, não serve)'
      : key.startsWith('eyJ')
        ? 'eyJ (JWT legado)'
        : 'desconhecido';
  return `prefixo ${prefix}, ${key.length} caracteres`;
}

export function createAdminClient() {
  const url = process.env.SUPABASE_URL?.trim();
  const raw = process.env.SUPABASE_SECRET_KEY ?? '';
  const key = raw.trim();

  if (!url || !key) {
    throw new Error('SUPABASE_URL e SUPABASE_SECRET_KEY são obrigatórias.');
  }
  if (raw !== key) {
    console.warn(
      'Aviso: SUPABASE_SECRET_KEY tinha espaços ou quebras de linha nas pontas (removidos).',
    );
  }
  const isSecretKey = /^sb_secret_[A-Za-z0-9_-]+$/.test(key);
  const isLegacyJwt = /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(key);
  if (!isSecretKey && !isLegacyJwt) {
    throw new Error(
      `SUPABASE_SECRET_KEY não parece uma chave secreta do Supabase (${describeKey(key)}). ` +
        'Use uma "secret key" (sb_secret_...) de Project Settings → API Keys.',
    );
  }

  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
