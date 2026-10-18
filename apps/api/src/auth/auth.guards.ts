import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import type { Identity } from './auth.repository';
import type { Environment } from '../config/environment';

export interface AuthenticatedRequest extends Request {
  identity?: Identity;
}

@Injectable()
export class AuthEnabledGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  canActivate(): boolean {
    this.auth.settings();
    return true;
  }
}

@Injectable()
export class AuthOriginGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Environment, true>) {}
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (
      req.method !== 'GET' &&
      req.headers.origin !== this.config.get('WEB_ORIGIN', { infer: true })
    )
      throw new ForbiddenException();
    if (req.method !== 'GET' && req.headers['sec-fetch-site'] === 'cross-site')
      throw new ForbiddenException();
    // Empty-body auth actions have no entity input to validate or mass assign.
    if (
      ['/auth/refresh', '/auth/logout'].some((suffix) =>
        req.path.endsWith(suffix),
      )
    ) {
      const body: unknown = req.body;
      if (
        body !== undefined &&
        (body === null ||
          typeof body !== 'object' ||
          Array.isArray(body) ||
          Object.keys(body).length !== 0)
      )
        throw new BadRequestException();
    }
    return true;
  }
}

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = req.headers.authorization;
    if (!header || !/^Bearer [A-Za-z0-9_.-]{1,2048}$/.test(header))
      throw new UnauthorizedException();
    req.identity = await this.auth.authenticate(header.slice(7));
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Identity => {
    const user = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>().identity;
    if (!user) throw new UnauthorizedException();
    return user;
  },
);
