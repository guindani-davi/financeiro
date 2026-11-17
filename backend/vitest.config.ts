import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// O SWC emite os metadados de decorators (emitDecoratorMetadata) que a injeção do Nest usa.
const plugins = [swc.vite({ module: { type: 'es6' } })];

export default defineConfig({
  test: {
    projects: [
      {
        plugins,
        test: {
          name: 'unit',
          globals: true,
          environment: 'node',
          include: ['src/**/*.spec.ts'],
          setupFiles: ['reflect-metadata'],
          env: {
            NODE_ENV: 'test',
            SUPABASE_URL: 'http://127.0.0.1:54321',
            SUPABASE_SECRET_KEY: 'test-only-not-a-secret',
            PASSWORD_PEPPER: 'test-only-pepper-0123456789abcdefghij',
            BCRYPT_COST: '4',
            JWT_SECRET: 'test-only-jwt-secret-0123456789abcdefghij',
            APP_URL: 'http://localhost:4200',
            EMAIL_PROVIDER: 'log',
          },
        },
      },
      {
        plugins,
        test: {
          // Contra o Supabase local (npm run db:start). Usa o backend/.env.
          name: 'e2e',
          globals: true,
          environment: 'node',
          include: ['test/**/*.e2e-spec.ts'],
          setupFiles: ['reflect-metadata', './test/setup-e2e.ts'],
          fileParallelism: false,
        },
      },
    ],
  },
});
