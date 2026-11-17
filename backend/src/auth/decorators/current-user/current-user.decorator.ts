import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { UnauthorizedException } from '../../exceptions/unauthorized/unauthorized.exception.js';
import { RequestContext } from '../../models/request-context.js';

export const REQUEST_CONTEXT_KEY = 'requestContext';

export type RequestWithContext = Request & { [REQUEST_CONTEXT_KEY]?: RequestContext };

/** Injeta o `RequestContext` do usuário autenticado no parâmetro do controller. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestContext => {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const requestContext = request[REQUEST_CONTEXT_KEY];
    if (!(requestContext instanceof RequestContext)) {
      throw new UnauthorizedException();
    }
    return requestContext;
  },
);
