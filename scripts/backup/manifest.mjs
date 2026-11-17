// Manifesto de um backup: quantas linhas cada tabela tem e quantos arquivos o Storage tem.
// Os números saem do próprio dump (blocos COPY do data.sql), então batem com o que foi salvo.
//
//   node scripts/backup/manifest.mjs create <pasta-do-backup>
//       grava <pasta>/manifest.json
//   node scripts/backup/manifest.mjs verify <pasta-do-backup>
//       confere o manifesto com o banco restaurado (psql em $RESTORE_DB_URL) e com os arquivos
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [mode, folder] = process.argv.slice(2);
if (!['create', 'verify'].includes(mode) || !folder) {
  console.error('Uso: manifest.mjs <create|verify> <pasta-do-backup>');
  process.exit(1);
}

/** Linhas por tabela, contadas nos blocos `COPY "schema"."tabela" (...) FROM stdin;` ... `\.` */
function countRowsInDump(dataSql) {
  const counts = {};
  let current = null;
  for (const line of dataSql.split('\n')) {
    if (current === null) {
      const match = /^COPY ("?[\w]+"?\."?[\w]+"?) .* FROM stdin;$/.exec(line);
      if (match) {
        current = match[1].replaceAll('"', '');
        counts[current] = 0;
      }
    } else if (line === '\\.') {
      current = null;
    } else {
      counts[current] += 1;
    }
  }
  return counts;
}

function countFiles(dir) {
  if (!existsSync(dir)) return 0;
  return readdirSync(dir).reduce((total, name) => {
    const path = join(dir, name);
    return total + (statSync(path).isDirectory() ? countFiles(path) : 1);
  }, 0);
}

function latestMigration() {
  const migrations = readdirSync('supabase/migrations').filter((name) => name.endsWith('.sql'));
  return migrations.sort().at(-1) ?? null;
}

const manifestPath = join(folder, 'manifest.json');

if (mode === 'create') {
  const manifest = {
    createdAt: new Date().toISOString(),
    latestMigration: latestMigration(),
    tables: countRowsInDump(readFileSync(join(folder, 'data.sql'), 'utf8')),
    storageFiles: countFiles(join(folder, 'storage')),
  };
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const rows = Object.values(manifest.tables).reduce((sum, count) => sum + count, 0);
  console.log(
    `Manifesto: ${Object.keys(manifest.tables).length} tabela(s), ${rows} linha(s), ${manifest.storageFiles} arquivo(s).`,
  );
} else {
  const dbUrl = process.env.RESTORE_DB_URL;
  if (!dbUrl) {
    console.error('Variável RESTORE_DB_URL ausente.');
    process.exit(1);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const problems = [];
  for (const [table, expected] of Object.entries(manifest.tables)) {
    const [schema, name] = table.split('.');
    const output = execFileSync(
      'psql',
      [dbUrl, '-tAc', `select count(*) from "${schema}"."${name}"`],
      { encoding: 'utf8' },
    );
    const actual = Number(output.trim());
    if (actual !== expected) problems.push(`${table}: esperado ${expected}, restaurado ${actual}`);
  }
  const files = countFiles(join(folder, 'storage'));
  if (files !== manifest.storageFiles) {
    problems.push(`Storage: esperado ${manifest.storageFiles} arquivo(s), encontrado ${files}`);
  }
  if (problems.length > 0) {
    console.error(`Restauração divergente:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(
    `Restauração conferida: ${Object.keys(manifest.tables).length} tabela(s) e ${files} arquivo(s) batem com o manifesto.`,
  );
}
