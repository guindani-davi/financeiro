// Baixa todos os arquivos do bucket de comprovantes para <destino>/attachments/...
// Uso: node scripts/backup/download-storage.mjs <destino>   (SUPABASE_URL e SUPABASE_SECRET_KEY)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const BUCKET = 'attachments';
const PAGE_SIZE = 1000;
const target = process.argv[2];
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;

if (!target || !SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error('Uso: download-storage.mjs <destino> (com SUPABASE_URL e SUPABASE_SECRET_KEY)');
  process.exit(1);
}

const storage = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage.from(BUCKET);

/** Lista recursivamente: no Storage, "pastas" são prefixos sem id. */
async function listFiles(prefix) {
  const files = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await storage.list(prefix, { limit: PAGE_SIZE, offset });
    if (error) throw new Error(`Falha ao listar "${prefix}": ${error.message}`);
    for (const entry of data) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) files.push(...(await listFiles(path)));
      else files.push(path);
    }
    if (data.length < PAGE_SIZE) return files;
  }
}

const files = await listFiles('');
for (const path of files) {
  const { data, error } = await storage.download(path);
  if (error) throw new Error(`Falha ao baixar "${path}": ${error.message}`);
  const destination = join(target, BUCKET, path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, Buffer.from(await data.arrayBuffer()));
}
mkdirSync(join(target, BUCKET), { recursive: true });
console.log(`${files.length} arquivo(s) baixado(s) do bucket ${BUCKET}.`);
