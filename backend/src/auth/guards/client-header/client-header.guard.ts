import { CLIENT_HEADER_NAME, CLIENT_HEADER_VALUE } from '@financeiro/shared';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ForbiddenException } from '../../exceptions/forbidden/forbidden.exception.js';

/**
 * Proteção extra contra CSRF nas rotas que usam o cookie: um formulário de outro site
 * não consegue enviar cabeçalhos próprios.
 */
@Injectable()
export class ClientHeaderGuard implements CanActivate {
  public canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (request.get(CLIENT_HEADER_NAME) !== CLIENT_HEADER_VALUE) {
      throw new ForbiddenException();
    }
    return true;
  }
}
