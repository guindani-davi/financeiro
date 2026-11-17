// Entrada da API. Não se chama main.ts de propósito: a Vercel detecta src/main.ts sozinha e o
// empacotaria como CommonJS. Na Vercel a entrada é backend/server.mjs (bundle ESM).
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  await app.listen(Number(process.env['PORT'] ?? 3000));
}

void bootstrap();
