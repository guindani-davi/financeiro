import type { NestExpressApplication } from '@nestjs/platform-express';

/** Configuração comum ao `main.ts` e aos testes e2e. */
export function configureApp(app: NestExpressApplication): void {
  app.setGlobalPrefix('api');
  app.disable('x-powered-by');
  app.enableShutdownHooks();
}
