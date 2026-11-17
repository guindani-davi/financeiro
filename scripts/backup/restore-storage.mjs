// Restauração: envia de volta ao bucket os arquivos de <pasta-do-backup>/storage/attachments/...
// Uso: node scripts/backup/restore-storage.mjs <pasta-do-backup>   (SUPABASE_URL e SUPABASE_SECRET_KEY)
// Arquivos que já existem no bucket são substituídos pela versão do backup.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const BUCKET = 'attachments';
const CONTENT_TYPES = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.heic': 'image/heic',
};

const folder = process.argv[2];
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!folder || !SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error(
    'Uso: restore-storage.mjs <pasta-do-backup> (com SUPABASE_URL e SUPABASE_SECRET_KEY)',
  );
  process.exit(1);
}

const root = join(folder, 'storage', BUCKET);
const storage = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage.from(BUCKET);

function listLocalFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listLocalFiles(path) : [path];
  });
}

const files = listLocalFiles(root);
for (const file of files) {
  const path = relative(root, file).split(sep).join('/');
  const { error } = await storage.upload(path, readFileSync(file), {
    contentType: CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    upsert: true,
  });
  if (error) throw new Error(`Falha ao enviar "${path}": ${error.message}`);
}
console.log(`${files.length} arquivo(s) enviado(s) ao bucket ${BUCKET}.`);
