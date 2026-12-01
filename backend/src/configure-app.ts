import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';

/** Configuração comum ao `bootstrap.ts` e aos testes e2e. */
export function configureApp(app: NestExpressApplication): void {
  app.setGlobalPrefix('api');
  app.disable('x-powered-by');
  // Atrás do proxy da Vercel: o IP real do cliente vem no X-Forwarded-For.
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cookieParser());
  // Dado financeiro não fica guardado no navegador nem em proxy: toda resposta vem do servidor.
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.enableShutdownHooks();
}
