// Junta o código da API (já compilado pelo tsc, com os metadados de decorators) num único
// dist/vercel/server.mjs. Na Vercel, a função não recebe o "type": "module" do package.json:
// arquivos .js soltos seriam carregados como CommonJS. Um único .mjs é sempre ESM.
// As dependências (node_modules) ficam de fora do bundle e são incluídas pela Vercel.
import { build } from 'esbuild';

await build({
  entryPoints: ['dist/bootstrap.js'],
  outfile: 'dist/vercel/server.mjs',
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  packages: 'external',
  sourcemap: true,
  logLevel: 'warning',
});
console.log('dist/vercel/server.mjs gerado.');
