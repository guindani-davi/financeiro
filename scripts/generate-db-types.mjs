// Gera backend/src/database/types.ts a partir do banco local.
// Só sobrescreve o arquivo se a geração der certo (um `>` direto apagaria o arquivo em caso de erro).
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as prettier from 'prettier';

const target = resolve(import.meta.dirname, '../backend/src/database/types.ts');

const generated = execFileSync(
  'npx',
  ['supabase', 'gen', 'types', 'typescript', '--local', '--schema', 'public'],
  { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'inherit'] },
);

if (!generated.includes('export type Database')) {
  console.error('Saída inesperada do supabase gen types; types.ts não foi alterado.');
  process.exit(1);
}

const options = (await prettier.resolveConfig(target)) ?? {};
writeFileSync(target, await prettier.format(generated, { ...options, filepath: target }));
console.log('types.ts atualizado.');
