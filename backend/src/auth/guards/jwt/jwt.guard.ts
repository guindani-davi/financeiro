import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../../decorators/public/public.decorator.js';
import {
  REQUEST_CONTEXT_KEY,
  type RequestWithContext,
} from '../../decorators/current-user/current-user.decorator.js';
import { UnauthorizedException } from '../../exceptions/unauthorized/unauthorized.exception.js';
import { RequestContext } from '../../models/request-context.js';
import type { AccessTokenPayload } from '../../services/implementations/auth.service.js';

/** Guard global: toda rota exige access token válido, exceto as marcadas com `@Public()`. */
@Injectable()
export class JwtGuard implements CanActivate {
  private readonly reflector: Reflector;
  private readonly jwtService: JwtService;

  public constructor(reflector: Reflector, jwtService: JwtService) {
    this.reflector = reflector;
    this.jwtService = jwtService;
  }

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const token = this.extractBearerToken(request.get('authorization'));
    if (!token) {
      throw new UnauthorizedException();
    }

    try {
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token);
      request[REQUEST_CONTEXT_KEY] = new RequestContext(payload.sub);
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }

  private extractBearerToken(header: string | undefined): string | null {
    const [scheme, token] = header?.split(' ') ?? [];
    return scheme === 'Bearer' && token ? token : null;
  }
}
