import { timingSafeEqual } from 'node:crypto';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { UnauthorizedException } from '../../auth/exceptions/unauthorized/unauthorized.exception.js';
import type { EnvironmentVariables } from '../../common/config/environment-variables.js';

/**
 * Rotas chamadas pelo cron da Vercel, que manda `Authorization: Bearer <CRON_SECRET>`. Sem o
 * segredo configurado, ninguém passa.
 */
@Injectable()
export class CronSecretGuard implements CanActivate {
  private readonly expected: Buffer | null;

  public constructor(config: ConfigService<EnvironmentVariables, true>) {
    const secret = config.get('CRON_SECRET', { infer: true });
    this.expected = secret ? Buffer.from(`Bearer ${secret}`) : null;
  }

  public canActivate(context: ExecutionContext): boolean {
    const header = context.switchToHttp().getRequest<Request>().get('authorization') ?? '';
    const received = Buffer.from(header);
    if (
      !this.expected ||
      received.length !== this.expected.length ||
      !timingSafeEqual(received, this.expected)
    ) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
