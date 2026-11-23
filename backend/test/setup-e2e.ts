import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Local: lê o backend/.env. No CI, as variáveis já vêm do ambiente.
const envFile = resolve(process.cwd(), '.env'); // o Vitest roda a partir de backend/
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

process.env['NODE_ENV'] = 'test';
process.env['BCRYPT_COST'] = '4';
process.env['EMAIL_PROVIDER'] = 'log';
// Chave fixa de teste para o Open Finance, se o .env não tiver uma.
process.env['ENCRYPTION_KEY'] ??= Buffer.alloc(32, 7).toString('base64');
process.env['CRON_SECRET'] ??= 'segredo-do-cron-de-teste-com-32-caracteres';
